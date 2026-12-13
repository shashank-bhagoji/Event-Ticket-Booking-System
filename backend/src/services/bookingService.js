import { pool, transaction } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import { validateTicketCount } from "../validation/tickets.js";
import { computeEventStatus } from "../utils/eventStatus.js";

/**
 * Books tickets inside a row-locked transaction to prevent overselling seats.
 */
export async function bookTickets(userId, eventId, tickets) {
    validateTicketCount(tickets);

    return transaction(async client => {
        const { rows } = await client.query(
            `SELECT *, NOW() AS server_time FROM events
       WHERE id=$1 AND deleted_at IS NULL
       FOR UPDATE`,
            [eventId]
        );

        const event = rows[0];

        if (!event)
            throw new AppError(404, "Event not found");

        const now = event.server_time ? new Date(event.server_time) : new Date();
        if (new Date(event.event_date) <= now)
            throw new AppError(409, "Event has already started");

        if (tickets > event.seats_available)
            throw new AppError(409, "Insufficient available seats");

        await client.query(
            `UPDATE events
       SET seats_available = seats_available - $1
       WHERE id=$2`,
            [tickets, eventId]
        );

        const booking = await client.query(
            `INSERT INTO bookings (
         user_id, event_id, tickets,
         unit_price, total_price
       )
       VALUES ($1,$2,$3,$4::numeric,$4::numeric*$3::integer)
       RETURNING *`,
            [userId, eventId, tickets, event.ticket_price]
        );

        return booking.rows[0];
    });
}

/**
 * Returns a user's historical and upcoming bookings with server-evaluated status and cancellation eligibility.
 */
export async function getMyBookings(userId) {
    const { rows } = await pool.query(
        `SELECT b.*, e.name AS event_name,
            e.venue, e.category, e.event_date, e.event_code,
            e.seats_available, NOW() AS server_time
     FROM bookings b
     JOIN events e ON e.id=b.event_id
     WHERE b.user_id=$1
     ORDER BY b.booked_at DESC`,
        [userId]
    );

    const fallbackNow = new Date();
    return rows.map((row) => {
        const serverTime = row.server_time ? new Date(row.server_time) : fallbackNow;
        const eventStatus = computeEventStatus(
            { event_date: row.event_date, seats_available: row.seats_available },
            serverTime
        );

        return {
            ...row,
            server_time: serverTime.toISOString(),
            event_status: eventStatus,
            can_cancel: row.status === "confirmed" && new Date(row.event_date) > serverTime,
        };
    });
}

/**
 * Cancels a confirmed booking owned by the user before start time and restores seats.
 */
export async function cancelBooking(userId, bookingId) {
    return transaction(async client => {
        const result = await client.query(
            `SELECT * FROM bookings
       WHERE id=$1
       FOR UPDATE`,
            [bookingId]
        );

        const booking = result.rows[0];

        if (!booking)
            throw new AppError(404, "Booking not found");

        if (booking.user_id !== userId)
            throw new AppError(403, "Not your booking");

        if (booking.status !== "confirmed")
            throw new AppError(409, "Booking already cancelled");

        const eventResult = await client.query(
            `SELECT *, NOW() AS server_time FROM events
       WHERE id=$1 FOR UPDATE`,
            [booking.event_id]
        );

        const event = eventResult.rows[0];

        const now = event.server_time ? new Date(event.server_time) : new Date();
        if (new Date(event.event_date) <= now)
            throw new AppError(409, "Event has already started");

        await client.query(
            `UPDATE events
       SET seats_available=seats_available+$1
       WHERE id=$2`,
            [booking.tickets, booking.event_id]
        );

        const { rows } = await client.query(
            `UPDATE bookings
       SET status='cancelled', cancelled_at=NOW()
       WHERE id=$1
       RETURNING *`,
            [bookingId]
        );

        return rows[0];
    });
}