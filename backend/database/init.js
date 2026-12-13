import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../src/config/database.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Applies database/schema.sql idempotently so tables and indexes exist on fresh deployments.
 */
export async function ensureSchema() {
    const schemaPath = path.join(__dirname, "schema.sql");
    const sql = await fs.readFile(schemaPath, "utf8");
    await pool.query(sql);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await ensureSchema();
    await pool.end();
    console.log("Database schema initialized");
}
