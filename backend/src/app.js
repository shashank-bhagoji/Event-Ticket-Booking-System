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

const app = express();

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

app.set("trust proxy", 1);

app.use(helmet());

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ""))) {
            return callback(null, true);
        }

        return callback(new AppError(403, "Origin not allowed by CORS"));
    },
    exposedHeaders: ["X-Server-Time"],
}));

app.use(express.json({ limit: "100kb" }));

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