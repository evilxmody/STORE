import { Router } from "express";
import { chat } from "../controllers/aiController.js";
import { aiRateLimit } from "../middleware/rateLimit.js";

const router = Router();

router.post("/chat", aiRateLimit, chat);

export default router;
