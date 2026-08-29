import { Router } from "express";
import {
  registerHandler,
  loginHandler,
  logoutHandler,
  profileHandler,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authLimiter } from "../middlewares/rate-limit.middleware.js";

const router = Router();

// H27: login/register comparten un rate limiter (fuerza bruta de credenciales).
// logout/profile no: requieren token y el perfil propio no es un vector.
router.post("/register", authLimiter, registerHandler);
router.post("/login", authLimiter, loginHandler);
router.post("/logout", authenticate, logoutHandler);
router.get("/profile", authenticate, profileHandler);

export default router;
