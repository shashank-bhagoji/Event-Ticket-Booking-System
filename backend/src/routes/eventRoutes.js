import { Router } from "express";
import { z } from "zod";

import {
    authenticate,
    adminOnly
} from "../middleware/auth.js";

import {
    createEvent,
    searchEvents,
    updateEvent,
    deleteEvent,
    addSeats
} from "../services/eventService.js";

import { bookTickets } from "../services/bookingService.js";
import { eventSchema } from "../validation/schemas.js";

const router = Router();

const idSchema = z.string().uuid();

const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

const dateQuerySchema = z.union([
    z.string().datetime({ offset: true }),
    z.string().regex(isoDateOnlyRegex, "Invalid date format"),
]);

const eventStatusSchema = z.enum(["upcoming", "past", "all"]).default("upcoming");

const listEventsSchema = z.object({
    status: eventStatusSchema,
}).strict();

const searchSchema = z.object({
    status: eventStatusSchema,
    name: z.string().optional(),
    venue: z.string().optional(),
    category: z.string().optional(),
    startDate: dateQuerySchema.optional()
        .transform((val) => val && isoDateOnlyRegex.test(val) ? `${val}T00:00:00.000Z` : val),
    endDate: dateQuerySchema.optional()
        .transform((val) => val && isoDateOnlyRegex.test(val) ? `${val}T23:59:59.999Z` : val),
    minPrice: z.coerce.number().nonnegative().optional(),
    maxPrice: z.coerce.number().nonnegative().optional(),
}).strict().refine(data =>
    data.minPrice === undefined ||
    data.maxPrice === undefined ||
    data.minPrice <= data.maxPrice,
    { message: "Minimum price cannot exceed maximum price" }
).refine(data =>
    !data.startDate ||
    !data.endDate ||
    new Date(data.startDate) <= new Date(data.endDate),
    { message: "Start date must be before end date" }
);

router.use(authenticate);

router.get("/", async (req, res) => {
    const query = listEventsSchema.parse(req.query);
    const events = await searchEvents(query);
    res.set("X-Server-Time", events[0]?.server_time || new Date().toISOString());
    res.json(events);
});

router.get("/search", async (req, res) => {
    const events = await searchEvents(searchSchema.parse(req.query));
    res.set("X-Server-Time", events[0]?.server_time || new Date().toISOString());
    res.json(events);
});

router.post("/", adminOnly, async (req, res) => {
    const event = eventSchema.parse(req.body);

    res.status(201).json(await createEvent(event));
});

router.put("/:id", adminOnly, async (req, res) => {
    const id = idSchema.parse(req.params.id);

    const event = eventSchema
        .omit({ seats_available: true })
        .parse(req.body);

    res.json(await updateEvent(id, event));
});

router.delete("/:id", adminOnly, async (req, res) => {
    await deleteEvent(idSchema.parse(req.params.id));

    res.status(204).end();
});

router.post("/:id/book", async (req, res) => {
    const id = idSchema.parse(req.params.id);

    res.status(201).json(
        await bookTickets(req.user.sub, id, req.body?.tickets)
    );
});

router.post("/:id/add-seats", adminOnly, async (req, res) => {
    const id = idSchema.parse(req.params.id);

    const seats = z.number().int().positive()
        .max(2147483647).parse(req.body?.seats);

    res.json(await addSeats(id, seats));
});

export default router;