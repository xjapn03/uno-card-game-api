import { Router } from "express";
import { getLeaderboardController } from "../controllers/stats.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { memoize } from "../middlewares/memoize.js";

const router = Router();

// Endpoint para el leaderboard. Cacheado por 30s.
router.get("/leaderboard", authenticate, memoize, getLeaderboardController);

export default router;
