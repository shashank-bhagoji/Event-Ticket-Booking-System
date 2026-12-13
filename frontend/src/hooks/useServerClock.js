import { useCallback, useEffect, useRef, useState } from "react";
import {
    computeServerOffsetMs,
    getNextBoundaryDelayMs,
} from "../utils/eventStatus";

/**
 * Tracks server-synchronized UTC time and invokes onBoundaryCrossed when an event starts.
 */
export function useServerClock(items, onBoundaryCrossed) {
    const [offsetMs, setOffsetMs] = useState(0);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const callbackRef = useRef(onBoundaryCrossed);
    callbackRef.current = onBoundaryCrossed;

    const syncServerTime = useCallback((serverTimeIso) => {
        const nextOffset = computeServerOffsetMs(serverTimeIso);
        setOffsetMs(nextOffset);
        setNowMs(Date.now() + nextOffset);
    }, []);

    useEffect(() => {
        const currentNow = Date.now() + offsetMs;
        setNowMs(currentNow);

        const delay = getNextBoundaryDelayMs(items, currentNow);
        if (delay === null) {
            return undefined;
        }

        const timer = setTimeout(() => {
            setNowMs(Date.now() + offsetMs);
            callbackRef.current?.();
        }, delay);

        return () => clearTimeout(timer);
    }, [items, offsetMs]);

    return { serverNowMs: nowMs, syncServerTime };
}
