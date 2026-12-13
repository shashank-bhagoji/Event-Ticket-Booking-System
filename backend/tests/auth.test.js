import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

process.env.JWT_SECRET ||= "test-jwt-secret";

const { mockQuery } = vi.hoisted(() => ({
    mockQuery: vi.fn(),
}));

vi.mock("../src/config/database.js", () => ({
    pool: { query: mockQuery },
    transaction: vi.fn(),
}));

import app from "../src/app.js";
import { isOriginAllowed, normalizeOrigin } from "../src/utils/cors.js";

describe("Authentication and core API protection", () => {
    beforeEach(() => {
        mockQuery.mockReset();
    });

    it("returns API info on GET /", async () => {
        const response = await request(app).get("/");

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            service: "EventPass API",
            status: "running",
            health: "/api/health",
        });
    });

    it("returns healthy status on GET /api/health", async () => {
        mockQuery.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] });

        const response = await request(app)
            .get("/api/health")
            .set("Origin", "http://localhost:5173");

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ status: "healthy" });
        expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    });

    it("rejects disallowed CORS origins with 403", async () => {
        const response = await request(app)
            .get("/api/health")
            .set("Origin", "https://evil.example.com");

        expect(response.status).toBe(403);
        expect(response.body.message).toBe("Origin not allowed by CORS");
    });

    it("allows deployed Vercel frontend by default when FRONTEND_URL is unset", async () => {
        const prevUrl = process.env.FRONTEND_URL;
        delete process.env.FRONTEND_URL;
        mockQuery.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] });

        try {
            const response = await request(app)
                .get("/api/health")
                .set("Origin", "https://event-ticket-booking-system-tawny.vercel.app");

            expect(response.status).toBe(200);
            expect(response.headers["access-control-allow-origin"]).toBe(
                "https://event-ticket-booking-system-tawny.vercel.app"
            );

            const previewHashRes = await request(app)
                .options("/api/auth/login")
                .set("Origin", "https://event-ticket-booking-system-f3mxhiqvf.vercel.app")
                .set("Access-Control-Request-Method", "POST")
                .set("Access-Control-Request-Headers", "Content-Type");

            expect(previewHashRes.status).toBe(204);
            expect(previewHashRes.headers["access-control-allow-origin"]).toBe(
                "https://event-ticket-booking-system-f3mxhiqvf.vercel.app"
            );
        } finally {
            if (prevUrl !== undefined) {
                process.env.FRONTEND_URL = prevUrl;
            }
        }
    });

    it("supports normalized FRONTEND_URL, Vercel preview subdomains, and OPTIONS preflight", async () => {
        const prevUrl = process.env.FRONTEND_URL;
        process.env.FRONTEND_URL = "https://eventpass.vercel.app/login, http://localhost:5173/";
        mockQuery.mockResolvedValue({ rows: [{ "?column?": 1 }] });

        try {
            const prodRes = await request(app)
                .get("/api/health")
                .set("Origin", "https://eventpass.vercel.app");

            expect(prodRes.status).toBe(200);
            expect(prodRes.headers["access-control-allow-origin"]).toBe("https://eventpass.vercel.app");
            expect(prodRes.headers["access-control-expose-headers"]).toContain("X-Server-Time");

            const previewRes = await request(app)
                .options("/api/events")
                .set("Origin", "https://eventpass-git-main-shashank.vercel.app")
                .set("Access-Control-Request-Method", "POST")
                .set("Access-Control-Request-Headers", "Authorization, Content-Type");

            expect(previewRes.status).toBe(204);
            expect(previewRes.headers["access-control-allow-origin"]).toBe(
                "https://eventpass-git-main-shashank.vercel.app"
            );
            expect(previewRes.headers["access-control-allow-headers"]).toContain("Authorization");

            const otherVercelRes = await request(app)
                .get("/api/health")
                .set("Origin", "https://unrelated-app.vercel.app");

            expect(otherVercelRes.status).toBe(403);

            const deploymentHashRes = await request(app)
                .options("/api/auth/login")
                .set("Origin", "https://event-ticket-booking-system-f3mxhiqvf.vercel.app")
                .set("Access-Control-Request-Method", "POST")
                .set("Access-Control-Request-Headers", "Content-Type");

            expect(deploymentHashRes.status).toBe(204);
        } finally {
            if (prevUrl === undefined) {
                delete process.env.FRONTEND_URL;
            } else {
                process.env.FRONTEND_URL = prevUrl;
            }
        }
    });

    it("returns 404 for unknown endpoints", async () => {
        const response = await request(app).get("/api/does-not-exist");

        expect(response.status).toBe(404);
        expect(response.body.message).toBe("Endpoint not found");
    });

    it("rejects malformed JSON request bodies", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .set("Content-Type", "application/json")
            .send("{invalid-json");

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("Invalid request body");
    });

    it("rejects unauthenticated event requests", async () => {
        const response = await request(app).get("/api/events");

        expect(response.status).toBe(401);
    });

    it("rejects unauthenticated booking requests", async () => {
        const response = await request(app).get("/api/bookings/me");

        expect(response.status).toBe(401);
    });

    it("rejects invalid JWT tokens", async () => {
        const response = await request(app)
            .get("/api/events")
            .set("Authorization", "Bearer invalid.token.value");

        expect(response.status).toBe(401);
        expect(response.body.message).toBe("Invalid or expired token");
    });

    it("rejects registration with an admin role", async () => {
        const response = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Test User",
                email: "test@example.com",
                password: "Password123",
                role: "ADMIN",
            });

        expect(response.status).toBe(400);
    });

    it("rejects registration with a short password", async () => {
        const response = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Test User",
                email: "test@example.com",
                password: "short",
            });

        expect(response.status).toBe(400);
    });

    it("registers a new user with lowercase email and returns 201", async () => {
        const createdUser = {
            id: "11111111-1111-4111-8111-111111111111",
            name: "Alice",
            email: "alice@example.com",
            role: "USER",
        };
        mockQuery.mockResolvedValueOnce({ rows: [createdUser] });

        const response = await request(app)
            .post("/api/auth/register")
            .send({
                name: "  Alice  ",
                email: "ALICE@EXAMPLE.COM",
                password: "Password123",
            });

        expect(response.status).toBe(201);
        expect(response.body).toEqual(createdUser);
        expect(mockQuery).toHaveBeenCalledTimes(1);
        expect(mockQuery.mock.calls[0][1][1]).toBe("alice@example.com");
    });

    it("returns 409 when registering with an existing email", async () => {
        mockQuery.mockRejectedValueOnce({ code: "23505" });

        const response = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Alice",
                email: "alice@example.com",
                password: "Password123",
            });

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Email already registered");
    });

    it("logs in a user and returns a signed JWT token", async () => {
        const passwordHash = await bcrypt.hash("Password123", 4);
        mockQuery.mockResolvedValueOnce({
            rows: [{
                id: "11111111-1111-4111-8111-111111111111",
                name: "Alice",
                email: "alice@example.com",
                password_hash: passwordHash,
                role: "USER",
            }],
        });

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: "ALICE@EXAMPLE.COM",
                password: "Password123",
            });

        expect(response.status).toBe(200);
        expect(response.body.user).toEqual({
            id: "11111111-1111-4111-8111-111111111111",
            name: "Alice",
            email: "alice@example.com",
            role: "USER",
        });

        const claims = jwt.verify(response.body.token, process.env.JWT_SECRET);
        expect(claims.sub).toBe("11111111-1111-4111-8111-111111111111");
        expect(claims.role).toBe("USER");
    });

    it("rejects login when user is not found", async () => {
        mockQuery.mockResolvedValueOnce({ rows: [] });

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: "nobody@example.com",
                password: "Password123",
            });

        expect(response.status).toBe(401);
        expect(response.body.message).toBe("Invalid email or password");
    });

    it("rejects login with an incorrect password", async () => {
        const passwordHash = await bcrypt.hash("CorrectPassword123", 4);
        mockQuery.mockResolvedValueOnce({
            rows: [{
                id: "11111111-1111-4111-8111-111111111111",
                name: "Alice",
                email: "alice@example.com",
                password_hash: passwordHash,
                role: "USER",
            }],
        });

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: "alice@example.com",
                password: "WrongPassword123",
            });

        expect(response.status).toBe(401);
        expect(response.body.message).toBe("Invalid email or password");
    });

    it("returns 500 on unexpected database errors during registration", async () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        mockQuery.mockRejectedValueOnce(new Error("Connection lost"));

        const response = await request(app)
            .post("/api/auth/register")
            .send({
                name: "Alice",
                email: "alice@example.com",
                password: "Password123",
            });

        expect(response.status).toBe(500);
        expect(response.body.message).toBe("Internal server error");
        errorSpy.mockRestore();
    });

    it("handles CORS helper wildcard, empty, and malformed origins safely", () => {
        expect(normalizeOrigin("")).toBe("");
        expect(normalizeOrigin("https://*.vercel.app")).toBe("https://*.vercel.app");
        expect(normalizeOrigin("http://[invalid")).toBe("http://[invalid");
        expect(isOriginAllowed("https://app.vercel.app", ["", "https://*.vercel.app"])).toBe(true);
        expect(isOriginAllowed("https://anything.com", ["*"])).toBe(true);
    });
});
