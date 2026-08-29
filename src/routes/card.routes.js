import { Router } from "express";
import {
  createCardHandler,
  getAllCardsHandler,
  getCardByIdHandler,
  updateCardHandler,
  deleteCardHandler,
} from "../controllers/card.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

// H23: el CRUD de cartas exige autenticacion (catalogo sin propiedad).
router.post("/", authenticate, createCardHandler);
router.get("/", authenticate, getAllCardsHandler);
router.get("/:id", authenticate, getCardByIdHandler);
router.put("/:id", authenticate, updateCardHandler);
router.delete("/:id", authenticate, deleteCardHandler);

export default router;
