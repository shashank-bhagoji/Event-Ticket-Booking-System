import { z } from "zod";

/** Zod validation schemas for user registration, login, and admin event mutations. */
export const registerSchema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(255)
        .transform(value => value.toLowerCase()),
    password: z.string().min(8).max(72)
        .refine(value => Buffer.byteLength(value) <= 72),
}).strict();

export const loginSchema = z.object({
    email: z.string().trim().email()
        .transform(value => value.toLowerCase()),
    password: z.string().min(1).max(72),
}).strict();

export const eventSchema = z.object({
    event_code: z.string().trim().min(1).max(50)
        .transform(value => value.toUpperCase()),
    name: z.string().trim().min(1).max(150),
    venue: z.string().trim().min(1).max(200),
    category: z.string().trim().min(1).max(50),
    event_date: z.string().datetime({ offset: true }),
    ticket_price: z.number().nonnegative()
        .max(9999999999.99)
        .multipleOf(0.01),
    seats_available: z.number().int()
        .nonnegative().max(2147483647),
}).strict();