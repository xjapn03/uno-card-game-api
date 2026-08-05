import { Router } from "express";
import {
  createGameHandler,
  getAllGamesHandler,
  getGameByIdHandler,
  updateGameHandler,
  deleteGameHandler,
} from "../controllers/game.controller.js";

const router = Router();

router.post("/", createGameHandler);
router.get("/", getAllGamesHandler);
router.get("/:id", getGameByIdHandler);
router.put("/:id", updateGameHandler);
router.delete("/:id", deleteGameHandler);

export default router;
