import { useState } from "react";
import { CalendarDays, MapPin, Ticket } from "lucide-react";
import api, { errorMessage } from "../services/api";
import StatusBadge from "./StatusBadge";
import { getEventStatus } from "../utils/eventStatus";

export default function EventCard({ event, refresh, serverNowMs }) {
    const [tickets, setTickets] = useState(1);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");

    const status = getEventStatus(event, serverNowMs);
    const isPast = status === "Past Event";
    const isSoldOut = status === "Sold Out";
    const unavailable = isPast || isSoldOut;

    async function book() {
        setLoading(true);
        setMessage("");

        try {
            await api.post(`/events/${event.id}/book`, {
                tickets: Number(tickets),
            });

            setMessage("Booking confirmed!");
            setTickets(1);
            refresh();
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setLoading(false);
        }
    }

    const buttonLabel = isPast
        ? "Booking Closed"
        : isSoldOut
            ? "Sold Out"
            : loading
                ? "Booking..."
                : "Book tickets";

    return (
        <article className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col">
            <div className="bg-indigo-950 text-white p-6">
                <div className="flex items-center justify-between gap-2">
                    <Ticket size={30} />
                    <StatusBadge status={status} />
                </div>
                <p className="mt-4 text-indigo-200">
                    {event.category} • {event.event_code}
                </p>
                <h2 className="text-2xl font-bold">{event.name}</h2>
            </div>

            <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                    <p className="flex gap-2 items-center">
                        <MapPin size={17} /> {event.venue}
                    </p>

                    <p className="flex gap-2 items-center">
                        <CalendarDays size={17} />
                        {new Date(event.event_date).toLocaleString()}
                    </p>

                    <div className="flex justify-between items-center">
                        <strong className="text-xl">
                            ₹{Number(event.ticket_price).toFixed(2)}
                        </strong>
                        <span>{event.seats_available} seats left</span>
                    </div>

                    {isPast ? (
                        <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                            This event has already taken place. Shown in read-only mode.
                        </p>
                    ) : (
                        <>
                            <label className="block">
                                Number of tickets
                                <input type="number" min="1"
                                    max={event.seats_available}
                                    value={tickets}
                                    disabled={unavailable}
                                    onChange={e => setTickets(e.target.value)} />
                            </label>

                            <p>
                                Total: ₹{(Number(event.ticket_price) *
                                    Number(tickets)).toFixed(2)}
                            </p>
                        </>
                    )}
                </div>

                <div className="space-y-2">
                    <button
                        disabled={unavailable || loading ||
                            !Number.isInteger(Number(tickets)) ||
                            Number(tickets) < 1 ||
                            Number(tickets) > event.seats_available}
                        onClick={book}
                        className="bg-indigo-600 text-white p-3 rounded-lg w-full">
                        {buttonLabel}
                    </button>

                    {message && <p role="status">{message}</p>}
                </div>
            </div>
        </article>
    );
}
