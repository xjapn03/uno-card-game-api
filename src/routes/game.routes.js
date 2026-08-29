import { Router } from "express";
import {
  getAllGamesHandler,
  getGameByIdHandler,
  updateGameHandler,
  deleteGameHandler,
  createGameSessionHandler,
  joinGameHandler,
  setPlayerReadyHandler,
  setPlayerUnreadyHandler,
  startGameHandler,
  leaveGameHandler,
  endGameHandler,
  dealGameHandler,
  playCardHandler,
  drawCardHandler,
  sayUnoHandler,
  challengeUnoHandler,
  getGameStatusHandler,
  getGamePlayersHandler,
  getCurrentPlayerHandler,
  getTopCardHandler,
  getGameScoresHandler,
  getPlayerHandHandler,
  getGameHistoryHandler,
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
router.post("/:id/unready", authenticate, setPlayerUnreadyHandler);
router.post("/:id/start", authenticate, startGameHandler);
router.post("/:id/leave", authenticate, leaveGameHandler);
router.post("/:id/end", authenticate, endGameHandler);
router.post("/:id/deal", authenticate, dealGameHandler);
router.post("/:id/play", authenticate, playCardHandler);
router.post("/:id/draw", authenticate, drawCardHandler);
router.post("/:id/uno", authenticate, sayUnoHandler);
router.post("/:id/challenge-uno", authenticate, challengeUnoHandler);

router.get("/:id/state", getGameStatusHandler);
router.get("/:id/players", getGamePlayersHandler);
router.get("/:id/current-player", getCurrentPlayerHandler);
router.get("/:id/top-card", getTopCardHandler);
router.get("/:id/scores", getGameScoresHandler);
router.get("/:id/hand", authenticate, getPlayerHandHandler);
router.get("/:id/history", getGameHistoryHandler);

export default router;
