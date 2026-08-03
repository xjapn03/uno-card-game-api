import { Router } from "express";
import playerRoutes from "./player.routes.js";
import gameRoutes from "./game.routes.js";
import cardRoutes from "./card.routes.js";

const router = Router();

router.use("/players", playerRoutes);
router.use("/games", gameRoutes);
router.use("/cards", cardRoutes);

// montar aqui las rutas de scores
// router.use("/scores", scoreRoutes);

export default router;
