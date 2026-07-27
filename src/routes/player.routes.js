import { Router } from "express";
import {
  createPlayerHandler,
  getAllPlayersHandler,
  getPlayerByIdHandler,
  updatePlayerHandler,
  deletePlayerHandler,
} from "../controllers/player.controller.js";

const router = Router();

router.post("/", createPlayerHandler);
router.get("/", getAllPlayersHandler);
router.get("/:id", getPlayerByIdHandler);
router.put("/:id", updatePlayerHandler);
router.delete("/:id", deletePlayerHandler);

export default router;
