import test from "node:test";
import assert from "node:assert/strict";
import {
    getEventStatus,
    isEventPast,
    computeServerOffsetMs,
    getNextBoundaryDelayMs,
} from "../src/utils/eventStatus.js";

test("getEventStatus returns Past Event, Sold Out, or Upcoming based on server time and seats", () => {
    const now = Date.parse("2026-12-13T10:00:00.000Z");

    assert.equal(
        getEventStatus({ event_date: "2026-12-13T09:59:59.000Z", seats_available: 10 }, now),
        "Past Event"
    );
    assert.equal(
        getEventStatus({ event_date: "2026-12-13T10:00:00.000Z", seats_available: 10 }, now),
        "Past Event"
    );
    assert.equal(
        getEventStatus({ event_date: "2026-12-13T10:05:00.000Z", seats_available: 0 }, now),
        "Sold Out"
    );
    assert.equal(
        getEventStatus({ event_date: "2026-12-13T10:05:00.000Z", seats_available: 5 }, now),
        "Upcoming"
    );
});

test("isEventPast handles exact boundary and future dates", () => {
    const now = Date.parse("2026-12-13T10:00:00.000Z");

    assert.equal(isEventPast({ event_date: "2026-12-13T10:00:00.000Z" }, now), true);
    assert.equal(isEventPast({ event_date: "2026-12-13T10:00:01.000Z" }, now), false);
});

test("computeServerOffsetMs returns difference between server time and client time", () => {
    const clientNow = Date.parse("2026-12-13T10:00:00.000Z");
    const offset = computeServerOffsetMs("2026-12-13T10:00:05.000Z", clientNow);

    assert.equal(offset, 5000);
    assert.equal(computeServerOffsetMs(null, clientNow), 0);
});

test("getNextBoundaryDelayMs picks nearest upcoming event expiration delay", () => {
    const now = Date.parse("2026-12-13T10:00:00.000Z");
    const events = [
        { event_date: "2026-12-13T09:00:00.000Z" },
        { event_date: "2026-12-13T10:00:30.000Z" },
        { event_date: "2026-12-13T10:00:10.000Z" },
    ];

    assert.equal(getNextBoundaryDelayMs(events, now), 10050);
    assert.equal(getNextBoundaryDelayMs([{ event_date: "2026-12-13T09:00:00.000Z" }], now), null);
});
