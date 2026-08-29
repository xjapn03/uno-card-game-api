import { Router } from "express";
import playerRoutes from "./player.routes.js";
import gameRoutes from "./game.routes.js";
import cardRoutes from "./card.routes.js";
import scoreRoutes from "./score.routes.js";
import { trackingStatsRouter } from "./tracking-stats.routes.js";
import authRoutes from "./auth.routes.js";
import statsRoutes from "./stats.routes.js";

const router = Router();

router.use("/players", playerRoutes);
router.use("/games", gameRoutes);
router.use("/cards", cardRoutes);
router.use("/scores", scoreRoutes);
router.use("/stats", trackingStatsRouter);
router.use("/auth", authRoutes);
router.use("/stats", statsRoutes);

export default router;
