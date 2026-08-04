import { Router } from "express";
import {
  createScoreHandler,
  getAllScoresHandler,
  getScoreByIdHandler,
  updateScoreHandler,
  deleteScoreHandler,
} from "../controllers/score.controller.js";

const router = Router();

router.post("/", createScoreHandler);
router.get("/", getAllScoresHandler);
router.get("/:id", getScoreByIdHandler);
router.put("/:id", updateScoreHandler);
router.delete("/:id", deleteScoreHandler);

export default router;
