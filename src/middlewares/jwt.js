import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { isTokenBlacklisted } from "../repositories/blacklisted-token.repository.js";

// Verifica un token (firma + blacklist) y devuelve su payload.
// DRY: la logica de JWT vive en UN solo lugar y la comparten:
//   - el middleware HTTP (auth.middleware.js)
//   - el middleware de autenticacion de socket.io (src/sockets/index.js)
// Lanza un Error si la firma es invalida o el token fue revocado (logout).
export const verifyToken = async (token) => {
  const payload = jwt.verify(token, env.jwtSecret);
  const blacklisted = await isTokenBlacklisted(payload.jti);
  if (blacklisted) throw new Error("Token invalido.");
  return payload;
};
