import { useCallback, useEffect, useRef, useState } from "react";
import EventCard from "../components/EventCard";
import EventStatusTabs from "../components/EventStatusTabs";
import api, { errorMessage, extractServerTime } from "../services/api";
import { useServerClock } from "../hooks/useServerClock";

const initialFilters = {
    name: "",
    venue: "",
    category: "",
    startDate: "",
    endDate: "",
    minPrice: "",
    maxPrice: "",
};

const filterLabels = {
    name: "Event name",
    venue: "Venue",
    category: "Category",
    startDate: "Start date",
    endDate: "End date",
    minPrice: "Min price",
    maxPrice: "Max price",
};

const tabHeadings = {
    upcoming: "Upcoming Events",
    past: "Past Events",
    all: "All Events",
};

export default function Dashboard() {
    const [events, setEvents] = useState([]);
    const [statusTab, setStatusTab] = useState("upcoming");
    const [filters, setFilters] = useState(initialFilters);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const syncClockRef = useRef(null);

    const load = useCallback(async (activeFilters, activeStatus) => {
        setLoading(true);
        setError("");

        try {
            const params = { status: activeStatus };

            for (const [key, value] of Object.entries(activeFilters)) {
                const cleaned = typeof value === "string" ? value.trim() : value;

                if (cleaned !== "") {
                    if (key === "startDate") {
                        params[key] = new Date(`${cleaned}T00:00:00.000`).toISOString();
                    } else if (key === "endDate") {
                        params[key] = new Date(`${cleaned}T23:59:59.999`).toISOString();
                    } else {
                        params[key] = cleaned;
                    }
                }
            }

            const response = await api.get("/events/search", { params });
            syncClockRef.current?.(extractServerTime(response));
            setEvents(response.data);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    const { serverNowMs, syncServerTime } = useServerClock(
        events,
        () => load(filters, statusTab)
    );
    syncClockRef.current = syncServerTime;

    useEffect(() => {
        load(initialFilters, "upcoming");
    }, [load]);

    function handleTabChange(nextStatus) {
        setStatusTab(nextStatus);
        load(filters, nextStatus);
    }

    return (
        <main className="max-w-7xl mx-auto p-5 space-y-6">
            <section className="bg-indigo-950 text-white rounded-3xl p-10">
                <p className="text-indigo-200">YOUR NEXT EXPERIENCE</p>
                <h1 className="text-4xl font-bold mt-3">
                    Discover extraordinary events.
                </h1>
                <p className="mt-3">
                    Find concerts, conferences, sports and more.
                </p>
            </section>

            <form
                onSubmit={e => { e.preventDefault(); load(filters, statusTab); }}
                className="bg-white rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">

                {Object.entries(filters).map(([key, value]) => (
                    <label key={key} className="block">
                        {filterLabels[key]}
                        <input
                            type={key.endsWith("Date") ? "date" :
                                key.endsWith("Price") ? "number" : "text"}
                            min={key.endsWith("Price") ? "0" : undefined}
                            step={key.endsWith("Price") ? "0.01" : undefined}
                            value={value}
                            onChange={e => setFilters({
                                ...filters, [key]: e.target.value
                            })} />
                    </label>
                ))}

                <button className="bg-indigo-600 text-white rounded-lg p-3">
                    Search events
                </button>

                <button type="button"
                    className="border rounded-lg p-3"
                    onClick={() => {
                        setFilters(initialFilters);
                        load(initialFilters, statusTab);
                    }}>
                    Reset filters
                </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-2xl font-bold">{tabHeadings[statusTab]}</h2>
                <EventStatusTabs value={statusTab} onChange={handleTabChange} />
            </div>

            {loading && <p>Loading events...</p>}
            {error && <p role="alert" className="text-red-600">{error}</p>}

            {!loading && !error && !events.length &&
                <p>No matching events found.</p>}

            <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {events.map(event => (
                    <EventCard
                        key={event.id}
                        event={event}
                        serverNowMs={serverNowMs}
                        refresh={() => load(filters, statusTab)}
                    />
                ))}
            </section>
        </main>
    );
}
