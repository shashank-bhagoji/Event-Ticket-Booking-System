import { Router } from "express";
import { register, login } from "../services/authService.js";
import {
    registerSchema,
    loginSchema
} from "../validation/schemas.js";

const router = Router();

router.post("/register", async (req, res) => {
    const data = registerSchema.parse(req.body);
    const user = await register(data);

    res.status(201).json(user);
});

router.post("/login", async (req, res) => {
    const data = loginSchema.parse(req.body);

    res.json(await login(data));
});

export default router;