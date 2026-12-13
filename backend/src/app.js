import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

import authRoutes from "./routes/authRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { pool } from "./config/database.js";
import { AppError } from "./utils/AppError.js";
import { isOriginAllowed, parseAllowedOrigins } from "./utils/cors.js";

const app = express();

app.set("trust proxy", 1);

app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
}));

app.use(cors({
    origin(origin, callback) {
        const allowedOrigins = parseAllowedOrigins(process.env.FRONTEND_URL);
        if (isOriginAllowed(origin, allowedOrigins)) {
            return callback(null, true);
        }

        return callback(new AppError(403, "Origin not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Server-Time"],
    optionsSuccessStatus: 204,
    maxAge: 86400,
}));

app.use(express.json({ limit: "100kb" }));

app.get("/", (req, res) => {
    res.json({
        service: "EventPass API",
        status: "running",
        health: "/api/health",
    });
});

app.get("/api/health", async (req, res) => {
    await pool.query("SELECT 1");

    res.json({ status: "healthy" });
});

app.use("/api/auth", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
}), authRoutes);

app.use("/api/events", eventRoutes);
app.use("/api/bookings", bookingRoutes);

app.use((req, res) => {
    res.status(404).json({
        message: "Endpoint not found",
    });
});

app.use(errorHandler);

export default app;