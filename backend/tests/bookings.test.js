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
import { validateTicketCount } from "../src/validation/tickets.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "33333333-3333-4333-8333-333333333333";
const EVENT_ID = "22222222-2222-4222-8222-222222222222";
const BOOKING_ID = "44444444-4444-4444-8444-444444444444";

const USER_TOKEN = jwt.sign(
    { sub: USER_ID, role: "USER" },
    process.env.JWT_SECRET,
    { algorithm: "HS256" }
);
const OTHER_USER_TOKEN = jwt.sign(
    { sub: OTHER_USER_ID, role: "USER" },
    process.env.JWT_SECRET,
    { algorithm: "HS256" }
);

describe("Ticket count validation", () => {
    it("accepts a positive whole number", () => {
        expect(() => validateTicketCount(2)).not.toThrow();
    });

    it.each([0, -1, 1.5, "2", null, undefined, 2147483648])(
        "rejects invalid ticket count: %s",
        (tickets) => {
            expect(() => validateTicketCount(tickets)).toThrow();
        }
    );
});

describe("Bookings API endpoints", () => {
    beforeEach(() => {
        mockQuery.mockReset();
        mockClientQuery.mockReset();
        mockTransaction.mockClear();
    });

    it("rejects booking with invalid ticket counts or missing body without touching DB", async () => {
        const resZero = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send({ tickets: 0 });

        expect(resZero.status).toBe(400);

        const resMissing = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(resMissing.status).toBe(400);
        expect(mockTransaction).not.toHaveBeenCalled();
    });

    it("returns 404 when booking a nonexistent event", async () => {
        mockClientQuery.mockResolvedValueOnce({ rows: [] });

        const response = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send({ tickets: 2 });

        expect(response.status).toBe(404);
        expect(response.body.message).toBe("Event not found");
    });

    it("rejects booking for an event that has already started", async () => {
        mockClientQuery.mockResolvedValueOnce({
            rows: [{
                id: EVENT_ID,
                event_date: "2020-01-01T10:00:00Z",
                ticket_price: "250.00",
                seats_available: 10,
            }],
        });

        const response = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send({ tickets: 2 });

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Event has already started");
    });

    it("rejects booking for sold-out upcoming events with 409", async () => {
        mockClientQuery.mockResolvedValueOnce({
            rows: [{
                id: EVENT_ID,
                event_date: "2028-01-01T10:00:00Z",
                ticket_price: "250.00",
                seats_available: 0,
            }],
        });

        const response = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send({ tickets: 1 });

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Insufficient available seats");
    });

    it("rejects booking when requested tickets exceed seats available", async () => {
        mockClientQuery.mockResolvedValueOnce({
            rows: [{
                id: EVENT_ID,
                event_date: "2028-01-01T10:00:00Z",
                ticket_price: "250.00",
                seats_available: 2,
            }],
        });

        const response = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send({ tickets: 5 });

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Insufficient available seats");
        expect(mockClientQuery).toHaveBeenCalledTimes(1);
    });

    it("books tickets successfully, decrements seats, and returns 201", async () => {
        const createdBooking = {
            id: BOOKING_ID,
            user_id: USER_ID,
            event_id: EVENT_ID,
            tickets: 2,
            unit_price: "250.00",
            total_price: "500.00",
            status: "confirmed",
        };
        mockClientQuery
            .mockResolvedValueOnce({
                rows: [{
                    id: EVENT_ID,
                    event_date: "2028-01-01T10:00:00Z",
                    ticket_price: "250.00",
                    seats_available: 10,
                }],
            })
            .mockResolvedValueOnce({ rowCount: 1 })
            .mockResolvedValueOnce({ rows: [createdBooking] });

        const response = await request(app)
            .post(`/api/events/${EVENT_ID}/book`)
            .set("Authorization", `Bearer ${USER_TOKEN}`)
            .send({ tickets: 2 });

        expect(response.status).toBe(201);
        expect(response.body).toEqual(createdBooking);
        expect(mockClientQuery.mock.calls[1][1]).toEqual([2, EVENT_ID]);
        expect(mockClientQuery.mock.calls[2][1]).toEqual([USER_ID, EVENT_ID, 2, "250.00"]);
    });

    it("prevents overselling when two users concurrently book the last remaining seat", async () => {
        let remainingSeats = 1;
        let rowLock = Promise.resolve();

        const serializedTx = async (work) => {
            const prev = rowLock;
            let release;
            rowLock = new Promise((resolve) => { release = resolve; });
            await prev;
            try {
                const txClient = {
                    query: vi.fn(async (sql, params) => {
                        if (sql.includes("FOR UPDATE")) {
                            expect(sql).toContain("FOR UPDATE");
                            return {
                                rows: [{
                                    id: EVENT_ID,
                                    event_date: "2028-01-01T10:00:00Z",
                                    ticket_price: "250.00",
                                    seats_available: remainingSeats,
                                }],
                            };
                        }
                        if (sql.includes("UPDATE events")) {
                            remainingSeats -= params[0];
                            return { rowCount: 1 };
                        }
                        return {
                            rows: [{
                                id: BOOKING_ID,
                                user_id: params[0],
                                event_id: params[1],
                                tickets: params[2],
                                unit_price: params[3],
                                total_price: "250.00",
                                status: "confirmed",
                            }],
                        };
                    }),
                };
                return await work(txClient);
            } finally {
                release();
            }
        };

        mockTransaction
            .mockImplementationOnce(serializedTx)
            .mockImplementationOnce(serializedTx);

        const [res1, res2] = await Promise.all([
            request(app)
                .post(`/api/events/${EVENT_ID}/book`)
                .set("Authorization", `Bearer ${USER_TOKEN}`)
                .send({ tickets: 1 }),
            request(app)
                .post(`/api/events/${EVENT_ID}/book`)
                .set("Authorization", `Bearer ${OTHER_USER_TOKEN}`)
                .send({ tickets: 1 }),
        ]);

        const statuses = [res1.status, res2.status].sort((a, b) => a - b);
        expect(statuses).toEqual([201, 409]);
        const conflict = res1.status === 409 ? res1 : res2;
        expect(conflict.body.message).toBe("Insufficient available seats");
        expect(remainingSeats).toBe(0);
    });

    it("preserves past, confirmed, and cancelled bookings with historical prices and server status on GET /api/bookings/me", async () => {
        const bookings = [
            {
                id: BOOKING_ID,
                event_name: "Past Conference",
                event_code: "PAST-1",
                venue: "Hall A",
                category: "conference",
                event_date: "2025-01-10T10:00:00.000Z",
                seats_available: 5,
                tickets: 2,
                unit_price: "500.00",
                total_price: "1000.00",
                status: "confirmed",
                server_time: "2026-12-13T09:00:00.000Z",
            },
            {
                id: "55555555-5555-4555-8555-555555555555",
                event_name: "Upcoming Concert",
                event_code: "UP-1",
                venue: "Arena",
                category: "concert",
                event_date: "2027-05-10T10:00:00.000Z",
                seats_available: 0,
                tickets: 1,
                unit_price: "799.00",
                total_price: "799.00",
                status: "confirmed",
                server_time: "2026-12-13T09:00:00.000Z",
            },
            {
                id: "66666666-6666-4666-8666-666666666666",
                event_name: "Cancelled Show",
                event_code: "CAN-1",
                venue: "Theatre",
                category: "theatre",
                event_date: "2027-06-10T10:00:00.000Z",
                seats_available: 20,
                tickets: 3,
                unit_price: "300.00",
                total_price: "900.00",
                status: "cancelled",
                server_time: "2026-12-13T09:00:00.000Z",
            },
        ];
        mockQuery.mockResolvedValueOnce({ rows: bookings });

        const response = await request(app)
            .get("/api/bookings/me")
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(200);
        expect(response.headers["x-server-time"]).toBeDefined();
        expect(response.body).toHaveLength(3);
        expect(response.body[0].event_status).toBe("Past Event");
        expect(response.body[0].can_cancel).toBe(false);
        expect(response.body[0].unit_price).toBe("500.00");
        expect(response.body[1].event_status).toBe("Sold Out");
        expect(response.body[1].can_cancel).toBe(true);
        expect(response.body[2].event_status).toBe("Upcoming");
        expect(response.body[2].can_cancel).toBe(false);
        expect(mockQuery.mock.calls[0][1]).toEqual([USER_ID]);
        expect(mockQuery.mock.calls[0][0]).not.toContain("deleted_at IS NULL");
    });

    it("returns 404 when cancelling a nonexistent booking", async () => {
        mockClientQuery.mockResolvedValueOnce({ rows: [] });

        const response = await request(app)
            .post(`/api/bookings/${BOOKING_ID}/cancel`)
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(404);
    });

    it("forbids cancelling another user's booking", async () => {
        mockClientQuery.mockResolvedValueOnce({
            rows: [{
                id: BOOKING_ID,
                user_id: OTHER_USER_ID,
                event_id: EVENT_ID,
                tickets: 2,
                status: "confirmed",
            }],
        });

        const response = await request(app)
            .post(`/api/bookings/${BOOKING_ID}/cancel`)
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(403);
        expect(response.body.message).toBe("Not your booking");
    });

    it("rejects cancelling an already cancelled booking", async () => {
        mockClientQuery.mockResolvedValueOnce({
            rows: [{
                id: BOOKING_ID,
                user_id: USER_ID,
                event_id: EVENT_ID,
                tickets: 2,
                status: "cancelled",
            }],
        });

        const response = await request(app)
            .post(`/api/bookings/${BOOKING_ID}/cancel`)
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Booking already cancelled");
    });

    it("rejects cancelling a booking after the event has started", async () => {
        mockClientQuery
            .mockResolvedValueOnce({
                rows: [{
                    id: BOOKING_ID,
                    user_id: USER_ID,
                    event_id: EVENT_ID,
                    tickets: 2,
                    status: "confirmed",
                }],
            })
            .mockResolvedValueOnce({
                rows: [{
                    id: EVENT_ID,
                    event_date: "2020-01-01T10:00:00Z",
                }],
            });

        const response = await request(app)
            .post(`/api/bookings/${BOOKING_ID}/cancel`)
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(409);
        expect(response.body.message).toBe("Event has already started");
    });

    it("cancels a confirmed booking before start time and restores seats", async () => {
        const cancelledBooking = {
            id: BOOKING_ID,
            user_id: USER_ID,
            event_id: EVENT_ID,
            tickets: 2,
            status: "cancelled",
        };
        mockClientQuery
            .mockResolvedValueOnce({
                rows: [{
                    id: BOOKING_ID,
                    user_id: USER_ID,
                    event_id: EVENT_ID,
                    tickets: 2,
                    status: "confirmed",
                }],
            })
            .mockResolvedValueOnce({
                rows: [{
                    id: EVENT_ID,
                    event_date: "2028-01-01T10:00:00Z",
                }],
            })
            .mockResolvedValueOnce({ rowCount: 1 })
            .mockResolvedValueOnce({ rows: [cancelledBooking] });

        const response = await request(app)
            .post(`/api/bookings/${BOOKING_ID}/cancel`)
            .set("Authorization", `Bearer ${USER_TOKEN}`);

        expect(response.status).toBe(200);
        expect(response.body.status).toBe("cancelled");
        expect(mockClientQuery.mock.calls[2][1]).toEqual([2, EVENT_ID]);
    });
});