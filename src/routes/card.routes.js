import { Router } from "express";
import {
  createCardHandler,
  getAllCardsHandler,
  getCardByIdHandler,
  updateCardHandler,
  deleteCardHandler,
} from "../controllers/card.controller.js";

const router = Router();

router.post("/", createCardHandler);
router.get("/", getAllCardsHandler);
router.get("/:id", getCardByIdHandler);
router.put("/:id", updateCardHandler);
router.delete("/:id", deleteCardHandler);

export default router;
