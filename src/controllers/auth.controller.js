import {
  registerUser,
  loginUser,
  logoutUser,
  getProfile,
} from "../services/user.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio de autenticacion.
// No contiene reglas de negocio ni acceso a datos.

export const registerHandler = async (req, res) => {
  const result = await registerUser(req.body);

  if (!result.success) {
    const isConflict = result.errors.some((error) => error.includes("ya esta registrado"));
    const statusCode = isConflict ? 409 : 400;
    return res.status(statusCode).json({ errors: result.errors });
  }

  return res.status(201).json({ message: result.message });
};

export const loginHandler = async (req, res) => {
  const result = await loginUser(req.body);

  if (!result.success) {
    return res.status(401).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const logoutHandler = async (req, res) => {
  const expiresAt = new Date(req.user.exp * 1000);
  const result = await logoutUser(req.user.jti, expiresAt);

  return res.status(200).json({ message: result.message });
};

export const profileHandler = async (req, res) => {
  const result = await getProfile(req.user.userId);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};
