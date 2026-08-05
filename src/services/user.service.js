import { hash, compare } from "bcryptjs";
import jwt from "jsonwebtoken";

const { sign } = jwt;
import { randomUUID } from "node:crypto";
import {
  createUser,
  findUserById,
  findUserByUsername,
  findUserByEmail,
} from "../repositories/user.repository.js";
import { addToBlacklist } from "../repositories/blacklisted-token.repository.js";
import { env } from "../config/env.js";

// Capa de logica de negocio de autenticacion.
// Los validadores son funciones puras; las operaciones orquestan repositorios.

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Funcion pura: valida los datos de registro sin tocar nada externo.
export const validateRegisterData = (data) => {
  const errors = [];

  if (!data.username || typeof data.username !== "string" || data.username.trim() === "") {
    errors.push("El nombre de usuario es obligatorio.");
  } else if (data.username.trim().length < 3) {
    errors.push("El nombre de usuario debe tener al menos 3 caracteres.");
  }

  if (!data.email || typeof data.email !== "string" || !EMAIL_REGEX.test(data.email)) {
    errors.push("El email debe ser un correo valido.");
  }

  if (!data.password || typeof data.password !== "string") {
    errors.push("La contrasena es obligatoria.");
  } else if (data.password.length < 8) {
    errors.push("La contrasena debe tener al menos 8 caracteres.");
  }

  return { isValid: errors.length === 0, errors };
};

// Funcion pura: valida los datos de login.
export const validateLoginData = (data) => {
  const errors = [];

  if (!data.username || typeof data.username !== "string" || data.username.trim() === "") {
    errors.push("El nombre de usuario es obligatorio.");
  }

  if (!data.password || typeof data.password !== "string") {
    errors.push("La contrasena es obligatoria.");
  }

  return { isValid: errors.length === 0, errors };
};

export const registerUser = async (userData) => {
  const { isValid, errors } = validateRegisterData(userData);
  if (!isValid) {
    return { success: false, errors };
  }

  const existingByUsername = await findUserByUsername(userData.username);
  if (existingByUsername) {
    return { success: false, errors: ["El nombre de usuario ya esta registrado."] };
  }

  const existingByEmail = await findUserByEmail(userData.email);
  if (existingByEmail) {
    return { success: false, errors: ["El email ya esta registrado."] };
  }

  const hashedPassword = await hash(userData.password, 10);
  await createUser({
    username: userData.username,
    email: userData.email,
    password: hashedPassword,
  });

  return { success: true, message: "User registered successfully" };
};

export const loginUser = async (loginData) => {
  const { isValid, errors } = validateLoginData(loginData);
  if (!isValid) {
    return { success: false, errors };
  }

  const user = await findUserByUsername(loginData.username);
  if (!user) {
    return { success: false, errors: ["Invalid credentials"] };
  }

  const passwordMatches = await compare(loginData.password, user.password);
  if (!passwordMatches) {
    return { success: false, errors: ["Invalid credentials"] };
  }

  const accessToken = sign(
    {
      userId: user.id,
      username: user.username,
      email: user.email,
      jti: randomUUID(),
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  return { success: true, data: { access_token: accessToken } };
};

export const logoutUser = async (token, expiresAt) => {
  await addToBlacklist(token, expiresAt);
  return { success: true, message: "User logged out successfully" };
};

export const getProfile = async (userId) => {
  const user = await findUserById(userId);
  if (!user) {
    return { success: false, errors: ["User not found"] };
  }
  return { success: true, data: { username: user.username, email: user.email } };
};
