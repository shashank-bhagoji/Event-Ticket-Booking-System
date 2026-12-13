const BADGE_STYLES = {
    Upcoming: "bg-emerald-100 text-emerald-800 border-emerald-200",
    "Sold Out": "bg-amber-100 text-amber-800 border-amber-200",
    "Past Event": "bg-slate-200 text-slate-700 border-slate-300",
    confirmed: "bg-emerald-100 text-emerald-800 border-emerald-200",
    cancelled: "bg-red-100 text-red-800 border-red-200",
};

/**
 * Renders a consistent status pill for event lifecycle and booking states.
 */
export default function StatusBadge({ status }) {
    const classes = BADGE_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";

    return (
        <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full border ${classes}`}>
            {status}
        </span>
    );
}
