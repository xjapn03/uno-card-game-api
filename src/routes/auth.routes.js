import { Router } from "express";
import {
  registerHandler,
  loginHandler,
  logoutHandler,
  profileHandler,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/register", registerHandler);
router.post("/login", loginHandler);
router.post("/logout", authenticate, logoutHandler);
router.get("/profile", authenticate, profileHandler);

export default router;
