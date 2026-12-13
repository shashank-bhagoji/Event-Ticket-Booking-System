import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../config/database.js";
import { AppError } from "../utils/AppError.js";

/**
 * Registers a standard USER account with a bcrypt-hashed password.
 */
export async function register({ name, email, password }) {
    const passwordHash = await bcrypt.hash(password, 12);

    try {
        const { rows } = await pool.query(
            `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role`,
            [name, email, passwordHash]
        );

        return rows[0];
    } catch (error) {
        if (error.code === "23505") {
            throw new AppError(409, "Email already registered");
        }

        throw error;
    }
}

/**
 * Authenticates a user by email and password and issues a signed HS256 JWT.
 */
export async function login({ email, password }) {
    const { rows } = await pool.query(
        "SELECT * FROM users WHERE email = $1",
        [email]
    );

    const user = rows[0];

    if (
        !user ||
        !(await bcrypt.compare(password, user.password_hash))
    ) {
        throw new AppError(401, "Invalid email or password");
    }

    const token = jwt.sign(
        { sub: user.id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "2h", algorithm: "HS256" }
    );

    return {
        token,
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
        },
    };
}