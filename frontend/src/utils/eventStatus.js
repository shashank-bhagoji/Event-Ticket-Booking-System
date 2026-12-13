const MAX_TIMEOUT_MS = 2147483647;

/**
 * Computes lifecycle status ("Past Event", "Sold Out", or "Upcoming") from event data and server time.
 */
export function getEventStatus(event, serverNowMs = Date.now()) {
    if (isEventPast(event, serverNowMs)) {
        return "Past Event";
    }

    if (Number(event.seats_available) <= 0) {
        return "Sold Out";
    }

    return "Upcoming";
}

/**
 * Returns true once the event's TIMESTAMPTZ start time has arrived or passed.
 */
export function isEventPast(event, serverNowMs = Date.now()) {
    const eventTimeMs = new Date(event.event_date).getTime();
    return Number.isFinite(eventTimeMs) && eventTimeMs <= serverNowMs;
}

/**
 * Computes clock skew between server UTC time and client clock in milliseconds.
 */
export function computeServerOffsetMs(serverTimeIso, clientNowMs = Date.now()) {
    if (!serverTimeIso) {
        return 0;
    }

    const serverMs = new Date(serverTimeIso).getTime();
    return Number.isFinite(serverMs) ? serverMs - clientNowMs : 0;
}

/**
 * Finds milliseconds until the earliest upcoming event crosses its start time (+50ms buffer).
 */
export function getNextBoundaryDelayMs(items = [], serverNowMs = Date.now()) {
    let minDelay = null;

    for (const item of items) {
        const eventMs = new Date(item.event_date).getTime();
        if (!Number.isFinite(eventMs) || eventMs <= serverNowMs) {
            continue;
        }

        const delay = eventMs - serverNowMs + 50;
        if (minDelay === null || delay < minDelay) {
            minDelay = delay;
        }
    }

    return minDelay === null ? null : Math.min(minDelay, MAX_TIMEOUT_MS);
}
