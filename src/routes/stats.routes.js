import { Router } from "express";
import { getLeaderboardController } from "../controllers/stats.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { cacheMiddleware } from "../middlewares/cache.instance.js";

const router = Router();

// Endpoint para el leaderboard. Cacheado por 30s.
// H1: la cache va DESPUES de authenticate: cada request valida el token
// (incluida la blacklist de logout) y solo el calculo del controlador se
// cachea. Si la cache estuviera antes, un HIT serviria datos sin revalidar
// el token (bypass de autenticacion con tokens revocados/expirados).
router.get("/leaderboard", authenticate, cacheMiddleware, getLeaderboardController);

export default router;
