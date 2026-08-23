import { verifyToken } from "./jwt.js";
import { logger } from "../config/logger.js";

// Middleware de autenticacion HTTP: extrae el Bearer token, verifica su firma
// y comprueba que no haya sido revocado en la blacklist (logout).
// La verificacion vive en verifyToken (src/middlewares/jwt.js), compartida
// con el middleware de socket.io (Req. 12) -> DRY.

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token no proporcionado." });
  }

  const token = authHeader.slice("Bearer ".length);

  try {
    const payload = await verifyToken(token);

    req.user = {
      userId: payload.userId,
      username: payload.username,
      email: payload.email,
      jti: payload.jti,
      exp: payload.exp,
    };
    return next();
  } catch (error) {
    logger.error("JWT verification failed", { message: error.message });
    // Distingue "revocado" (verifyToken lanza "Token invalido.") de "firma invalida".
    return res
      .status(401)
      .json({ error: error?.message === "Token invalido." ? "Token invalido." : "Token invalido o expirado." });
  }
};
