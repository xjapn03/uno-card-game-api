import { Router } from "express";
import {
  getAllGamesHandler,
  getGameByIdHandler,
  updateGameHandler,
  deleteGameHandler,
  createGameSessionHandler,
  joinGameHandler,
  setPlayerReadyHandler,
  startGameHandler,
  leaveGameHandler,
  endGameHandler,
} from "../controllers/game.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", getAllGamesHandler);
router.get("/:id", getGameByIdHandler);
router.put("/:id", updateGameHandler);
router.delete("/:id", deleteGameHandler);

router.post("/", authenticate, createGameSessionHandler);
router.post("/:id/join", authenticate, joinGameHandler);
router.post("/:id/ready", authenticate, setPlayerReadyHandler);
router.post("/:id/start", authenticate, startGameHandler);
router.post("/:id/leave", authenticate, leaveGameHandler);
router.post("/:id/end", authenticate, endGameHandler);

export default router;
