/**
 * Operational HTTP error with an explicit status code for API responses.
 */
export class AppError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}