import { Router } from "express";
import playerRoutes from "./player.routes.js";
import gameRoutes from "./game.routes.js";

const router = Router();

router.use("/players", playerRoutes);
router.use("/games", gameRoutes);

// montar aqui las rutas de cards y scores
// router.use("/cards", cardRoutes);
// router.use("/scores", scoreRoutes);

export default router;
