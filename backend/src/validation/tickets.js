import { AppError } from "../utils/AppError.js";

/**
 * Ensures requested ticket count is a positive 32-bit integer before starting a booking transaction.
 */
export function validateTicketCount(tickets) {
    if (
        !Number.isInteger(tickets) ||
        tickets < 1 ||
        tickets > 2147483647
    ) {
        throw new AppError(
            400,
            "Ticket count must be a positive whole number"
        );
    }
}