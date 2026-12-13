import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middleware/auth.js";

import {
    getMyBookings,
    cancelBooking
} from "../services/bookingService.js";

const router = Router();

router.use(authenticate);

router.get("/me", async (req, res) => {
    const bookings = await getMyBookings(req.user.sub);
    res.set("X-Server-Time", bookings[0]?.server_time || new Date().toISOString());
    res.json(bookings);
});

router.post("/:id/cancel", async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);

    res.json(await cancelBooking(req.user.sub, id));
});

export default router;