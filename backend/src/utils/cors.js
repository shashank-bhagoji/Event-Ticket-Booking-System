/**
 * Normalizes a configured origin string into its canonical scheme://host[:port] origin.
 */
export function normalizeOrigin(rawOrigin) {
    const trimmed = String(rawOrigin || "").trim().replace(/\/+$/, "");
    if (!trimmed) {
        return "";
    }

    if (trimmed.includes("*")) {
        return trimmed;
    }

    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        return new URL(withScheme).origin;
    } catch {
        return trimmed;
    }
}

const PROJECT_VERCEL_ORIGINS = [
    "https://event-ticket-booking-system.vercel.app",
    "https://event-ticket-booking-system-*.vercel.app",
];

const DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    ...PROJECT_VERCEL_ORIGINS,
].join(",");

/**
 * Parses comma-separated FRONTEND_URL entries into normalized origin strings.
 */
export function parseAllowedOrigins(rawEnv) {
    const configured = (rawEnv || DEFAULT_ALLOWED_ORIGINS)
        .split(",")
        .map(normalizeOrigin)
        .filter(Boolean);

    return Array.from(new Set([...configured, ...PROJECT_VERCEL_ORIGINS]));
}

/**
 * Checks whether an incoming Origin header is permitted by configured origins or Vercel preview URLs.
 */
export function isOriginAllowed(requestOrigin, configuredOrigins) {
    if (!requestOrigin) {
        return true;
    }

    const normalizedRequest = normalizeOrigin(requestOrigin);

    for (const allowed of configuredOrigins) {
        if (!allowed) {
            continue;
        }

        if (allowed === "*" || normalizedRequest === allowed) {
            return true;
        }

        if (allowed.includes("*")) {
            const escaped = allowed
                .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
                .replace(/\*/g, "[^/]+");
            if (new RegExp(`^${escaped}$`, "i").test(normalizedRequest)) {
                return true;
            }
        }

        // Allow preview deployments belonging to the configured Vercel project (https://<project>-*.vercel.app).
        const vercelMatch = allowed.match(/^https:\/\/([a-z0-9-]+)\.vercel\.app$/i);
        if (vercelMatch) {
            const projectPrefix = `https://${vercelMatch[1].toLowerCase()}-`;
            const lowerRequest = normalizedRequest.toLowerCase();
            if (
                lowerRequest.startsWith(projectPrefix) &&
                lowerRequest.endsWith(".vercel.app")
            ) {
                return true;
            }
        }
    }

    return false;
}
