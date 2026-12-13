import "dotenv/config";
import app from "./app.js";
import { pool } from "./config/database.js";
import { ensureSchema } from "../database/init.js";

const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET || !process.env.DATABASE_URL) {
    throw new Error("Required environment variables missing");
}

if (
    process.env.NODE_ENV === "production" &&
    process.env.JWT_SECRET === "YOUR_GENERATED_SECRET"
) {
    throw new Error("JWT_SECRET must be changed from placeholder in production");
}

await pool.query("SELECT 1");
await ensureSchema();

const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`API running on port ${PORT}`);
});

/**
 * Drains HTTP connections and closes the PostgreSQL pool on termination signals.
 */
function shutdown(signal) {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
        await pool.end();
        process.exit(0);
    });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));