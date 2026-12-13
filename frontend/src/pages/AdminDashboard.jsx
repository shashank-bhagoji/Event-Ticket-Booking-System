import { useCallback, useEffect, useRef, useState } from "react";
import EventStatusTabs from "../components/EventStatusTabs";
import StatusBadge from "../components/StatusBadge";
import api, { errorMessage, extractServerTime } from "../services/api";
import { useServerClock } from "../hooks/useServerClock";
import { getEventStatus } from "../utils/eventStatus";

const emptyForm = {
    event_code: "",
    name: "",
    venue: "",
    category: "",
    event_date: "",
    ticket_price: "",
    seats_available: "",
};

export default function AdminDashboard() {
    const [events, setEvents] = useState([]);
    const [statusTab, setStatusTab] = useState("upcoming");
    const [form, setForm] = useState(emptyForm);
    const [editing, setEditing] = useState(null);
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);

    const syncClockRef = useRef(null);

    const load = useCallback(async (activeTab) => {
        try {
            const response = await api.get("/events", {
                params: { status: activeTab },
            });
            syncClockRef.current?.(extractServerTime(response));
            setEvents(response.data);
        } catch (error) {
            setMessage(errorMessage(error));
        }
    }, []);

    const { serverNowMs, syncServerTime } = useServerClock(
        events,
        () => load(statusTab)
    );
    syncClockRef.current = syncServerTime;

    useEffect(() => {
        load("upcoming");
    }, [load]);

    function handleTabChange(nextStatus) {
        setStatusTab(nextStatus);
        load(nextStatus);
    }

    async function action(work) {
        setBusy(true);
        setMessage("");

        try {
            await work();
            await load(statusTab);
            setMessage("Operation completed successfully.");
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    function save(e) {
        e.preventDefault();

        action(async () => {
            const data = {
                ...form,
                event_date: new Date(form.event_date).toISOString(),
                ticket_price: Number(form.ticket_price),
                seats_available: Number(form.seats_available),
            };

            if (editing) {
                delete data.seats_available;
                await api.put(`/events/${editing}`, data);
            } else {
                await api.post("/events", data);
            }

            setEditing(null);
            setForm(emptyForm);
        });
    }

    function edit(event) {
        setEditing(event.id);

        const date = new Date(event.event_date);

        const localDate = new Date(
            date.getTime() - date.getTimezoneOffset() * 60000
        ).toISOString().slice(0, 16);

        setForm({
            event_code: event.event_code,
            name: event.name,
            venue: event.venue,
            category: event.category,
            event_date: localDate,
            ticket_price: event.ticket_price,
            seats_available: event.seats_available,
        });
    }

    return (
        <main className="max-w-6xl mx-auto p-6 space-y-6">
            <h1 className="text-3xl font-bold">Event Management</h1>

            {message && <p role="status">{message}</p>}

            <form onSubmit={save}
                className="bg-white rounded-xl p-6 grid md:grid-cols-2 gap-4">

                <h2 className="md:col-span-2 text-xl font-bold">
                    {editing ? "Update event" : "Create event"}
                </h2>

                {Object.entries(form).map(([key, value]) => {
                    const isNumber = ["ticket_price", "seats_available"].includes(key);

                    return (
                        <label key={key}>
                            {key.replaceAll("_", " ")}

                            <input required
                                disabled={editing && key === "seats_available"}
                                type={key === "event_date" ? "datetime-local" :
                                    isNumber ? "number" : "text"}
                                step={isNumber ? (key === "ticket_price" ? "0.01" : "1") : undefined}
                                min={isNumber ? "0" : undefined}
                                value={value}
                                onChange={e => setForm({
                                    ...form, [key]: e.target.value
                                })} />
                        </label>
                    );
                })}

                <button disabled={busy}
                    className="bg-indigo-600 text-white p-3 rounded-lg">
                    {editing ? "Save changes" : "Create event"}
                </button>

                <button type="button" onClick={() => {
                    setEditing(null);
                    setForm(emptyForm);
                }}>
                    Clear form
                </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-2xl font-bold">Events</h2>
                <EventStatusTabs value={statusTab} onChange={handleTabChange} disabled={busy} />
            </div>

            {!events.length && (
                <p className="text-slate-600">No events found for this view.</p>
            )}

            {events.map(event => {
                const status = getEventStatus(event, serverNowMs);
                const isPast = status === "Past Event";

                return (
                    <article key={event.id}
                        className="bg-white border rounded-xl p-5 space-y-3">

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="font-bold text-lg">{event.name}</h2>
                            <div className="flex items-center gap-2">
                                <StatusBadge status={status} />
                                {isPast && (
                                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                        Read-only
                                    </span>
                                )}
                            </div>
                        </div>

                        <p className="text-sm text-slate-600">
                            {event.event_code} • {event.category} • {event.venue}
                        </p>
                        <p>
                            {new Date(event.event_date).toLocaleString()} — ₹{Number(event.ticket_price).toFixed(2)} — {event.seats_available} seats
                        </p>

                        {isPast && (
                            <p className="text-sm text-slate-500">
                                Past events are preserved in read-only mode and cannot be edited, deleted, or modified.
                            </p>
                        )}

                        <div className="flex flex-wrap gap-3">
                            <button
                                disabled={busy || isPast}
                                title={isPast ? "Past events are read-only" : undefined}
                                onClick={() => edit(event)}
                                className="border rounded-lg px-4 py-2">
                                Edit
                            </button>

                            <button
                                disabled={busy || isPast}
                                title={isPast ? "Cannot add seats to a past event" : undefined}
                                onClick={() => {
                                    const input = window.prompt("Number of seats to add");

                                    if (input === null) return;

                                    const seats = Number(input);

                                    if (!Number.isInteger(seats) || seats < 1) {
                                        setMessage("Enter a positive whole number.");
                                        return;
                                    }

                                    action(() => api.post(
                                        `/events/${event.id}/add-seats`, { seats }
                                    ));
                                }}
                                className="border rounded-lg px-4 py-2">
                                Add seats
                            </button>

                            <button
                                disabled={busy || isPast}
                                title={isPast ? "Past events are read-only" : undefined}
                                onClick={() => {
                                    if (window.confirm("Delete this event?")) {
                                        action(async () => {
                                            await api.delete(`/events/${event.id}`);
                                            if (editing === event.id) {
                                                setEditing(null);
                                                setForm(emptyForm);
                                            }
                                        });
                                    }
                                }}
                                className="text-red-600 border rounded-lg px-4 py-2">
                                Delete
                            </button>
                        </div>
                    </article>
                );
            })}
        </main>
    );
}
