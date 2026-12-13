const DEFAULT_LOCAL_API_URL = "http://localhost:5000/api";
const DEFAULT_PROD_API_URL = "https://event-ticket-booking-system-7pcz.onrender.com/api";

/**
 * Normalizes VITE_API_URL so Render/production base URLs always target the /api prefix.
 */
export function resolveApiBaseUrl(rawUrl, isProd = false) {
    const fallback = isProd ? DEFAULT_PROD_API_URL : DEFAULT_LOCAL_API_URL;
    const cleaned = (rawUrl || fallback)
        .trim()
        .replace(/\/+$/, "");

    if (!cleaned) {
        return fallback;
    }

    return cleaned.endsWith("/api") ? cleaned : `${cleaned}/api`;
}
