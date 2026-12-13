import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET ||= "test-jwt-secret";

const { mockQuery, mockClientQuery, mockTransaction } = vi.hoisted(() => {
    const clientQuery = vi.fn();
    return {
        mockQuery: vi.fn(),
        mockClientQuery: clientQuery,
        mockTransaction: vi.fn(async (work) => work({ query: clientQuery })),
    };
});

vi.mock("../src/config/database.js", () => ({
    pool: { query: mockQuery },
    transaction: mockTransaction,
}));

import app from "../src/app.js";

const EVENT_ID = "22222222-2222-4222-8222-222222222222";
const USER_TOKEN = jwt.sign(
    { sub: "11111111-1111-4111-8111-111111111111", role: "USER" },
    process.env.JWT_SECRET,
    { algorithm: "HS256" }
);
const ADMIN_TOKEN = jwt.sign(
    { sub: "99999999-9999-4999-8999-999999999999", role: "ADMIN" },
    process.env.JWT_SECRET,
    { algorithm: "HS256" }
);

const futureEventPayload = {
    event_code: "conf-2027",
    name: "Tech Summit 2027",
    venue: "Convention Center",
    category: "conference",
    event_date: "2027-06-15T10:00:00Z",
    ticket_price: 499.99,
    seats_available: 150,
};

describe("Events API endpoints", () => {
    beforeEach(() => {
        mockQuery.mockReset();
        mockClientQuery.mockReset();
        mockTransaction.mockClear();
    });

    it("forbids non-admin users from creating events", async () => {
        const response = await request(app)
            .post("/api/events")
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send(futureEventPayload);

        expect(response.status).toBe(403);
        expect(response.body.message).toBe("Admin access required");
    });

    it("allows an admin to create an event and normalizes event_code", async () => {
        const savedEvent = {
            id: EVENT_ID,
            ...futureEventPayload,
            event_code: "CONF-2027",
        };
        mockQuery.mockResolvedValueOnce({ rows: [savedEvent] });

        const response = await request(app)
            .post("/api/events")
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send(futureEventPayload);

        expect(response.status).toBe(201);
        expect(response.body).toEqual(savedEvent);
        expect(mockQuery.mock.calls[0][1][0]).toBe("CONF-2027");
    });

    it("rejects duplicate event codes with 409", async () => {
        mockQuery.mockRejectedValueOnce({ code: "23505" });

        const response = await request(app)
            .post("/api/events")
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send(futureEventPayload);

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Event code or unique value already exists");
    });

    it("lists upcoming events by default on GET /api/events with dynamic status", async () => {
        const events = [{
            id: EVENT_ID,
            name: "Tech Summit 2027",
            event_date: "2027-06-15T10:00:00.000Z",
            seats_available: 150,
            server_time: "2026-12-13T09:00:00.000Z",
        }];
        mockQuery.mockResolvedValueOnce({ rows: events });

        const response = await request(app)
            .get("/api/events")
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(200);
        expect(response.headers["x-server-time"]).toBeDefined();
        expect(response.body[0].status).toBe("Upcoming");
        expect(mockQuery.mock.calls[0][0]).toContain("event_date > NOW()");
        expect(mockQuery.mock.calls[0][0]).toContain("deleted_at IS NULL");
    });

    it("supports status=past and status=all on GET /api/events and computes Sold Out / Past Event", async () => {
        mockQuery.mockResolvedValueOnce({
            rows: [{
                id: EVENT_ID,
                name: "Ended Event",
                event_date: "2026-12-01T10:00:00.000Z",
                seats_available: 10,
                server_time: "2026-12-13T09:00:00.000Z",
            }],
        });

        const pastRes = await request(app)
            .get("/api/events")
            .query({ status: "past" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(pastRes.status).toBe(200);
        expect(pastRes.body[0].status).toBe("Past Event");
        expect(mockQuery.mock.calls[0][0]).toContain("event_date <= NOW()");
        expect(mockQuery.mock.calls[0][0]).toContain("deleted_at IS NULL");

        mockQuery.mockResolvedValueOnce({
            rows: [{
                id: EVENT_ID,
                name: "Sold Out Event",
                event_date: "2027-06-15T10:00:00.000Z",
                seats_available: 0,
                server_time: "2026-12-13T09:00:00.000Z",
            }],
        });

        const allRes = await request(app)
            .get("/api/events")
            .query({ status: "all" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(allRes.status).toBe(200);
        expect(allRes.body[0].status).toBe("Sold Out");
        expect(mockQuery.mock.calls[1][0]).not.toContain("event_date > NOW()");
        expect(mockQuery.mock.calls[1][0]).not.toContain("event_date <= NOW()");
        expect(mockQuery.mock.calls[1][0]).toContain("deleted_at IS NULL");
    });

    it("rejects invalid status query parameter on GET /api/events and /search", async () => {
        const listRes = await request(app)
            .get("/api/events")
            .query({ status: "archived" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(listRes.status).toBe(400);

        const searchRes = await request(app)
            .get("/api/events/search")
            .query({ status: "archived" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(searchRes.status).toBe(400);
    });

    it("combines status=past and status=all with search filters on GET /api/events/search", async () => {
        mockQuery.mockResolvedValueOnce({ rows: [] });

        const pastSearch = await request(app)
            .get("/api/events/search")
            .query({ status: "past", category: "conference" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(pastSearch.status).toBe(200);
        expect(mockQuery.mock.calls[0][0]).toContain("event_date <= NOW()");
        expect(mockQuery.mock.calls[0][0]).toContain("category ILIKE $1");

        mockQuery.mockResolvedValueOnce({ rows: [] });

        const allSearch = await request(app)
            .get("/api/events/search")
            .query({ status: "all", venue: "Hubballi" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(allSearch.status).toBe(200);
        expect(mockQuery.mock.calls[1][0]).not.toContain("event_date > NOW()");
        expect(mockQuery.mock.calls[1][0]).not.toContain("event_date <= NOW()");
        expect(mockQuery.mock.calls[1][0]).toContain("venue ILIKE $1");
    });

    it("searches events by name, venue, category, date range, and price range", async () => {
        mockQuery.mockResolvedValueOnce({ rows: [] });

        const response = await request(app)
            .get("/api/events/search")
            .query({
                name: "Tech",
                venue: "Center",
                category: "conference",
                startDate: "2027-01-01T00:00:00Z",
                endDate: "2027-12-31T23:59:59Z",
                minPrice: "100",
                maxPrice: "1000",
            })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(200);
        const [sql, params] = mockQuery.mock.calls[0];
        expect(sql).toContain("name ILIKE $1");
        expect(sql).toContain("venue ILIKE $2");
        expect(sql).toContain("category ILIKE $3");
        expect(sql).toContain("event_date >= $4");
        expect(sql).toContain("event_date <= $5");
        expect(sql).toContain("ticket_price >= $6");
        expect(sql).toContain("ticket_price <= $7");
        expect(params).toEqual([
            "%Tech%",
            "%Center%",
            "%conference%",
            "2027-01-01T00:00:00Z",
            "2027-12-31T23:59:59Z",
            100,
            1000,
        ]);
    });

    it("rejects search when minPrice exceeds maxPrice or startDate exceeds endDate", async () => {
        const badPrice = await request(app)
            .get("/api/events/search")
            .query({ minPrice: "500", maxPrice: "100" })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(badPrice.status).toBe(400);

        const badDate = await request(app)
            .get("/api/events/search")
            .query({
                startDate: "2027-06-01T00:00:00Z",
                endDate: "2027-01-01T00:00:00Z",
            })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(badDate.status).toBe(400);
    });

    it("expands YYYY-MM-DD date filters to cover the entire day", async () => {
        mockQuery.mockResolvedValueOnce({ rows: [] });

        const response = await request(app)
            .get("/api/events/search")
            .query({
                startDate: "2026-12-22",
                endDate: "2026-12-22",
            })
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(200);
        expect(mockQuery.mock.calls[0][1]).toEqual([
            "2026-12-22T00:00:00.000Z",
            "2026-12-22T23:59:59.999Z",
        ]);
    });

    it("updates an upcoming event for admin and rejects seats_available changes on PUT", async () => {
        const { seats_available, ...updatePayload } = futureEventPayload;

        const invalidRes = await request(app)
            .put(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send({ ...updatePayload, seats_available });

        expect(invalidRes.status).toBe(400);

        const updated = { id: EVENT_ID, ...updatePayload, event_code: "CONF-2027" };
        mockClientQuery
            .mockResolvedValueOnce({ rows: [{ id: EVENT_ID, event_date: "2027-06-15T10:00:00Z" }] })
            .mockResolvedValueOnce({ rows: [updated] });

        const okRes = await request(app)
            .put(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send(updatePayload);

        expect(okRes.status).toBe(200);
        expect(okRes.body).toEqual(updated);
    });

    it("rejects editing a past event with 409", async () => {
        const { seats_available: _, ...updatePayload } = futureEventPayload;
        mockClientQuery.mockResolvedValueOnce({
            rows: [{ id: EVENT_ID, event_date: "2020-01-01T10:00:00Z" }],
        });

        const response = await request(app)
            .put(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send(updatePayload);

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Past events are read-only and cannot be edited");
    });

    it("returns 404 when updating a nonexistent event", async () => {
        const { seats_available: _, ...updatePayload } = futureEventPayload;
        mockClientQuery.mockResolvedValueOnce({ rows: [] });

        const response = await request(app)
            .put(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send(updatePayload);

        expect(response.status).toBe(404);
    });

    it("rejects updating an upcoming event to a duplicate event_code with 409", async () => {
        const { seats_available: _, ...updatePayload } = futureEventPayload;
        mockClientQuery
            .mockResolvedValueOnce({ rows: [{ id: EVENT_ID, event_date: "2027-06-15T10:00:00Z" }] })
            .mockRejectedValueOnce({ code: "23505" });

        const response = await request(app)
            .put(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send(updatePayload);

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Event code or unique value already exists");
    });

    it("returns 400 when adding seats overflows PostgreSQL integer limits", async () => {
        mockClientQuery
            .mockResolvedValueOnce({ rows: [{ id: EVENT_ID, event_date: "2027-06-15T10:00:00Z" }] })
            .mockRejectedValueOnce({ code: "22003" });

        const response = await request(app)
            .post(`/api/events/${EVENT_ID}/add-seats`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send({ seats: 100 });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe("Invalid database value");
    });

    it("prevents deleting an event with active bookings or past events, and deletes unused upcoming events", async () => {
        mockClientQuery
            .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: EVENT_ID, event_date: "2027-06-15T10:00:00Z" }] })
            .mockResolvedValueOnce({ rowCount: 1 });

        const conflictRes = await request(app)
            .delete(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`);

        expect(conflictRes.status).toBe(409);
        expect(conflictRes.body.message).toBe("Event has active bookings");

        mockClientQuery
            .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: EVENT_ID, event_date: "2020-01-01T10:00:00Z" }] })
            .mockResolvedValueOnce({ rowCount: 0 });

        const pastDeleteRes = await request(app)
            .delete(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`);

        expect(pastDeleteRes.status).toBe(409);
        expect(pastDeleteRes.body.message).toBe("Past events are read-only and cannot be deleted");

        mockClientQuery
            .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: EVENT_ID, event_date: "2027-06-15T10:00:00Z" }] })
            .mockResolvedValueOnce({ rowCount: 0 })
            .mockResolvedValueOnce({ rowCount: 1 });

        const deleteRes = await request(app)
            .delete(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`);

        expect(deleteRes.status).toBe(204);
    });

    it("returns 404 when deleting a nonexistent event", async () => {
        mockClientQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });

        const response = await request(app)
            .delete(`/api/events/${EVENT_ID}`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`);

        expect(response.status).toBe(404);
    });

    it("allows admin to add seats to upcoming events and rejects past events or invalid counts", async () => {
        const badRes = await request(app)
            .post(`/api/events/${EVENT_ID}/add-seats`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send({ seats: 0 });

        expect(badRes.status).toBe(400);

        const missingBodyRes = await request(app)
            .post(`/api/events/${EVENT_ID}/add-seats`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`);

        expect(missingBodyRes.status).toBe(400);

        mockClientQuery.mockResolvedValueOnce({
            rows: [{ id: EVENT_ID, event_date: "2020-01-01T10:00:00Z" }],
        });

        const pastAddRes = await request(app)
            .post(`/api/events/${EVENT_ID}/add-seats`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send({ seats: 50 });

        expect(pastAddRes.status).toBe(409);
        expect(pastAddRes.body.message).toBe("Cannot add seats to a past event");

        mockClientQuery
            .mockResolvedValueOnce({ rows: [{ id: EVENT_ID, event_date: "2027-06-15T10:00:00Z" }] })
            .mockResolvedValueOnce({
                rows: [{ id: EVENT_ID, seats_available: 200 }],
            });

        const okRes = await request(app)
            .post(`/api/events/${EVENT_ID}/add-seats`)
            .set("Authorization", `Bearer ${ADMIN_TOKEN}`)
            .send({ seats: 50 });

        expect(okRes.status).toBe(200);
        expect(okRes.body.seats_available).toBe(200);
    });
});
