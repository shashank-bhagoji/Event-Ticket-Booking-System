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

describe("Authentication and core API protection", () => {
    beforeEach(() => {
        mockQuery.mockReset();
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
});
