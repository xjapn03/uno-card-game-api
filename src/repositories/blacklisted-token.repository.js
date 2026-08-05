import { BlacklistedToken } from "../models/index.js";

// Capa de acceso a datos para tokens revocados.
// La blacklist se usa para invalidar tokens JWT al cerrar sesion.

export const addToBlacklist = async (token, expiresAt) => {
  const record = await BlacklistedToken.create({ token, expiresAt });
  return Boolean(record);
};

export const isTokenBlacklisted = async (token) => {
  const record = await BlacklistedToken.findOne({ where: { token } });
  return Boolean(record);
};
