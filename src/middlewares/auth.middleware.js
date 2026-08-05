import jwt from "jsonwebtoken";
import { isTokenBlacklisted } from "../repositories/blacklisted-token.repository.js";
import { env } from "../config/env.js";

const { verify } = jwt;

// Middleware de autenticacion: extrae el Bearer token, verifica su firma
// y comprueba que no haya sido revocado en la blacklist (logout).

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token no proporcionado." });
  }

  const token = authHeader.slice("Bearer ".length);

  try {
    const payload = verify(token, env.jwtSecret);

    const blacklisted = await isTokenBlacklisted(token);
    if (blacklisted) {
      return res.status(401).json({ error: "Token invalido." });
    }

    req.user = {
      userId: payload.userId,
      username: payload.username,
      email: payload.email,
      jti: payload.jti,
      exp: payload.exp,
    };
    req.token = token;
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Token invalido o expirado." });
  }
};
