/**
 * Computes lifecycle status for an event against server time and remaining seats.
 */
export function computeEventStatus(event, now = new Date()) {
    if (new Date(event.event_date) <= now) {
        return "Past Event";
    }

    if (Number(event.seats_available) <= 0) {
        return "Sold Out";
    }

    return "Upcoming";
}

/**
 * Attaches server-calculated lifecycle status and ISO server timestamp to an event.
 */
export function enrichEvent(event, fallbackNow = new Date()) {
    const serverTime = event.server_time
        ? new Date(event.server_time)
        : fallbackNow;

    return {
        ...event,
        server_time: serverTime.toISOString(),
        status: computeEventStatus(event, serverTime),
    };
}
