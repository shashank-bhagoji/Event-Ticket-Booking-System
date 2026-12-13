import { useCallback, useEffect, useRef, useState } from "react";
import StatusBadge from "../components/StatusBadge";
import api, { errorMessage, extractServerTime } from "../services/api";
import { useServerClock } from "../hooks/useServerClock";
import { getEventStatus, isEventPast } from "../utils/eventStatus";

export default function MyBookings() {
    const [bookings, setBookings] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [pending, setPending] = useState(null);

    const syncClockRef = useRef(null);

    const load = useCallback(async () => {
        try {
            const response = await api.get("/bookings/me");
            syncClockRef.current?.(extractServerTime(response));
            setBookings(response.data);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    const { serverNowMs, syncServerTime } = useServerClock(bookings, load);
    syncClockRef.current = syncServerTime;

    useEffect(() => {
        load();
    }, [load]);

    async function cancel(id) {
        if (!window.confirm("Cancel this booking?")) return;

        setPending(id);
        setError("");

        try {
            await api.post(`/bookings/${id}/cancel`);
            await load();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(null);
        }
    }

    return (
        <main className="max-w-5xl mx-auto p-6 space-y-5">
            <h1 className="text-3xl font-bold">My Bookings</h1>

            {error && <p role="alert" className="text-red-600">{error}</p>}
            {loading && <p>Loading bookings...</p>}

            {!loading && !bookings.length && <p>No bookings yet.</p>}

            {bookings.map(booking => {
                const eventStatus = getEventStatus(
                    {
                        event_date: booking.event_date,
                        seats_available: booking.seats_available ?? 1,
                    },
                    serverNowMs
                );
                const eventStarted = isEventPast(booking, serverNowMs);
                const canCancel = booking.status === "confirmed" && !eventStarted;

                return (
                    <article key={booking.id}
                        className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">

                        <div className="flex flex-wrap justify-between items-center gap-2">
                            <div>
                                <h2 className="text-xl font-bold">{booking.event_name}</h2>
                                <p className="text-sm text-slate-500">
                                    {booking.event_code}{booking.category ? ` • ${booking.category}` : ""}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge status={eventStatus} />
                                <StatusBadge status={booking.status} />
                            </div>
                        </div>

                        <p>{booking.venue}</p>
                        <p>Event date: {new Date(booking.event_date).toLocaleString()}</p>
                        <p>
                            Tickets: {booking.tickets} × ₹{Number(booking.unit_price).toFixed(2)} ={" "}
                            <strong>₹{Number(booking.total_price).toFixed(2)}</strong>
                        </p>
                        <p className="text-sm text-slate-500">
                            Booked at: {new Date(booking.booked_at).toLocaleString()}
                            {booking.cancelled_at
                                ? ` • Cancelled at: ${new Date(booking.cancelled_at).toLocaleString()}`
                                : ""}
                        </p>

                        {canCancel ? (
                            <button
                                disabled={pending === booking.id}
                                onClick={() => cancel(booking.id)}
                                className="border border-red-500 text-red-600 rounded-lg px-4 py-2">
                                {pending === booking.id ? "Cancelling..." : "Cancel booking"}
                            </button>
                        ) : booking.status === "confirmed" && eventStarted ? (
                            <button
                                disabled
                                className="border border-slate-300 text-slate-500 rounded-lg px-4 py-2">
                                Cancellation Closed (Event Started)
                            </button>
                        ) : null}
                    </article>
                );
            })}
        </main>
    );
}
