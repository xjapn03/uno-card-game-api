import { Router } from "express";
import {
  createPlayerHandler,
  getAllPlayersHandler,
  getPlayerByIdHandler,
  updatePlayerHandler,
  deletePlayerHandler,
} from "../controllers/player.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

// H23: todo el CRUD de jugadores exige autenticacion (protege emails y evita
// crear/modificar perfiles ajenos; la propiedad se valida en el service).
router.post("/", authenticate, createPlayerHandler);
router.get("/", authenticate, getAllPlayersHandler);
router.get("/:id", authenticate, getPlayerByIdHandler);
router.put("/:id", authenticate, updatePlayerHandler);
router.delete("/:id", authenticate, deletePlayerHandler);

export default router;
