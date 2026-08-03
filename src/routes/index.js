import { Router } from "express";
import playerRoutes from "./player.routes.js";

const router = Router();

router.use("/players", playerRoutes);

// montar aqui las rutas de games, cards y scores
// router.use("/games", gameRoutes);
// router.use("/cards", cardRoutes);
// router.use("/scores", scoreRoutes);

export default router;
