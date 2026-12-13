import jwt from "jsonwebtoken";
import { AppError } from "../utils/AppError.js";

/**
 * Verifies the Bearer JWT from the Authorization header and attaches claims to req.user.
 */
export function authenticate(req, res, next) {
    const header = req.headers.authorization;

    if (!header?.startsWith("Bearer ")) {
        return next(new AppError(401, "Authentication required"));
    }

    try {
        req.user = jwt.verify(
            header.slice(7),
            process.env.JWT_SECRET,
            { algorithms: ["HS256"] }
        );

        next();
    } catch {
        next(new AppError(401, "Invalid or expired token"));
    }
}

/**
 * Restricts route access to authenticated users with the ADMIN role.
 */
export function adminOnly(req, res, next) {
    if (req.user.role !== "ADMIN") {
        return next(new AppError(403, "Admin access required"));
    }

    next();
}