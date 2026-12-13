const TABS = [
    { id: "upcoming", label: "Upcoming Events" },
    { id: "past", label: "Past Events" },
    { id: "all", label: "All Events" },
];

/**
 * Accessible responsive tab switcher shared across User and Admin event dashboards.
 */
export default function EventStatusTabs({ value, onChange, disabled = false }) {
    return (
        <div
            role="tablist"
            aria-label="Event lifecycle filter"
            className="inline-flex flex-wrap gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200"
        >
            {TABS.map((tab) => {
                const active = value === tab.id;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={disabled}
                        onClick={() => onChange(tab.id)}
                        className={
                            active
                                ? "px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white shadow-sm"
                                : "px-4 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-white"
                        }
                    >
                        {tab.label}
                    </button>
                );
            })}
        </div>
    );
}
