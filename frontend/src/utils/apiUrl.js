/**
 * Normalizes VITE_API_URL so Render/production base URLs always target the /api prefix.
 */
export function resolveApiBaseUrl(rawUrl) {
    const cleaned = (rawUrl || "http://localhost:5000/api")
        .trim()
        .replace(/\/+$/, "");

    if (!cleaned) {
        return "http://localhost:5000/api";
    }

    return cleaned.endsWith("/api") ? cleaned : `${cleaned}/api`;
}
