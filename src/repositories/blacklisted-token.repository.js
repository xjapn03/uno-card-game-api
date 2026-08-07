import { BlacklistedToken } from "../models/blacklisted-token.model.js";

// Capa de acceso a datos para tokens revocados.
// La blacklist guarda el claim jti (JWT ID, un UUID) para invalidar tokens
// al cerrar sesion, en vez de almacenar el token completo.

export const addToBlacklist = async (jti, expiresAt) => {
  const record = await BlacklistedToken.create({ jti, expiresAt });
  return Boolean(record);
};

export const isTokenBlacklisted = async (jti) => {
  const record = await BlacklistedToken.findOne({ where: { jti } });
  return Boolean(record);
};
