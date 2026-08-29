import { Router } from "express";
import {
  createScoreHandler,
  getAllScoresHandler,
  getScoreByIdHandler,
  updateScoreHandler,
  deleteScoreHandler,
} from "../controllers/score.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

// H23: el CRUD de scores exige autenticacion. La creacion queda reservada al
// servidor (fin de partida); la edicion/borrado exige ser dueno del score.
router.post("/", authenticate, createScoreHandler);
router.get("/", authenticate, getAllScoresHandler);
router.get("/:id", authenticate, getScoreByIdHandler);
router.put("/:id", authenticate, updateScoreHandler);
router.delete("/:id", authenticate, deleteScoreHandler);

export default router;
