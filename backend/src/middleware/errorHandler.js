import { ZodError } from "zod";

/**
 * Global Express error handler mapping validation, PostgreSQL, and AppError codes to HTTP JSON responses.
 */
export function errorHandler(error, req, res, next) {
    if (error instanceof ZodError) {
        return res.status(400).json({
            message: "Invalid request data",
            errors: error.issues,
        });
    }

    if (error.code === "23505") {
        return res.status(409).json({
            message: "Event code or unique value already exists",
        });
    }

    if (["23514", "22003", "22P02"].includes(error.code)) {
        return res.status(400).json({
            message: "Invalid database value",
        });
    }

    if (error instanceof SyntaxError && error.status === 400) {
        return res.status(400).json({
            message: "Invalid request body",
        });
    }

    if (error.statusCode) {
        return res.status(error.statusCode).json({
            message: error.message,
        });
    }

    console.error(error);

    res.status(500).json({
        message: "Internal server error",
    });
}