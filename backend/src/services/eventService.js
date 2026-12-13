import { pool, transaction } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import { enrichEvent } from "../utils/eventStatus.js";

export async function createEvent(event) {
    const { rows } = await pool.query(
        `INSERT INTO events (
       event_code, name, venue, category,
       event_date, ticket_price, seats_available
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING *`,
        [
            event.event_code,
            event.name,
            event.venue,
            event.category,
            event.event_date,
            event.ticket_price,
            event.seats_available,
        ]
    );

    return rows[0];
}

/**
 * Searches non-deleted events filtered by lifecycle status (upcoming, past, all) and query criteria.
 */
export async function searchEvents(filters = {}) {
    const status = filters.status || "upcoming";
    const conditions = ["deleted_at IS NULL"];

    if (status === "upcoming") {
        conditions.push("event_date > NOW()");
    } else if (status === "past") {
        conditions.push("event_date <= NOW()");
    }

    const values = [];

    function addCondition(expression, value) {
        values.push(value);

        conditions.push(
            expression.replace("?", `$${values.length}`)
        );
    }

    for (const field of ["name", "venue", "category"]) {
        if (filters[field]) {
            addCondition(
                `${field} ILIKE ?`,
                `%${filters[field]}%`
            );
        }
    }

    if (filters.startDate)
        addCondition("event_date >= ?", filters.startDate);

    if (filters.endDate)
        addCondition("event_date <= ?", filters.endDate);

    if (filters.minPrice !== undefined)
        addCondition("ticket_price >= ?", filters.minPrice);

    if (filters.maxPrice !== undefined)
        addCondition("ticket_price <= ?", filters.maxPrice);

    const orderDirection = status === "past" ? "DESC" : "ASC";

    const { rows } = await pool.query(
        `SELECT *, NOW() AS server_time FROM events
     WHERE ${conditions.join(" AND ")}
     ORDER BY event_date ${orderDirection}`,
        values
    );

    const fallbackNow = new Date();
    return rows.map((row) => enrichEvent(row, fallbackNow));
}

async function lockEvent(client, id) {
    const result = await client.query(
        `SELECT id, event_date, NOW() AS server_time FROM events
       WHERE id=$1 AND deleted_at IS NULL
       FOR UPDATE`,
        [id]
    );

    if (!result?.rows?.length && !result?.rowCount) {
        throw new AppError(404, "Event not found");
    }

    return result.rows?.[0];
}

function assertEventUpcoming(event, pastMessage) {
    const now = event?.server_time ? new Date(event.server_time) : new Date();
    if (event?.event_date && new Date(event.event_date) <= now) {
        throw new AppError(409, pastMessage);
    }
}

/**
 * Updates an upcoming event's details; past events are read-only.
 */
export async function updateEvent(id, event) {
    return transaction(async client => {
        const existing = await lockEvent(client, id);
        assertEventUpcoming(existing, "Past events are read-only and cannot be edited");

        const { rows } = await client.query(
            `UPDATE events SET
           event_code=$1, name=$2, venue=$3,
           category=$4, event_date=$5,
           ticket_price=$6
         WHERE id=$7 AND deleted_at IS NULL
         RETURNING *`,
            [
                event.event_code,
                event.name,
                event.venue,
                event.category,
                event.event_date,
                event.ticket_price,
                id,
            ]
        );

        return rows[0];
    });
}

/**
 * Soft-deletes an upcoming event only if it has no active confirmed bookings; past events are preserved.
 */
export async function deleteEvent(id) {
    return transaction(async client => {
        const existing = await lockEvent(client, id);

        const bookings = await client.query(
            `SELECT id FROM bookings
       WHERE event_id=$1 AND status='confirmed'
       LIMIT 1`,
            [id]
        );

        if (bookings.rowCount)
            throw new AppError(409, "Event has active bookings");

        assertEventUpcoming(existing, "Past events are read-only and cannot be deleted");

        await client.query(
            "UPDATE events SET deleted_at=NOW() WHERE id=$1",
            [id]
        );
    });
}

/**
 * Adds available seats to an upcoming event; past events cannot be modified.
 */
export async function addSeats(id, seats) {
    return transaction(async client => {
        const existing = await lockEvent(client, id);
        assertEventUpcoming(existing, "Cannot add seats to a past event");

        const { rows } = await client.query(
            `UPDATE events
         SET seats_available = seats_available + $1
         WHERE id=$2 AND deleted_at IS NULL
         RETURNING *`,
            [seats, id]
        );

        return rows[0];
    });
}