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
import {
  validateRegisterData,
  validateLoginData,
} from "../validators/user.validator.js";

// Capa de logica de negocio de autenticacion.
// Los validadores puros viven en src/validators/; aqui solo se orquesta.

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

export const logoutUser = async (jti, expiresAt) => {
  await addToBlacklist(jti, expiresAt);
  return { success: true, message: "User logged out successfully" };
};

export const getProfile = async (userId) => {
  const user = await findUserById(userId);
  if (!user) {
    return { success: false, errors: ["User not found"] };
  }
  return { success: true, data: { username: user.username, email: user.email } };
};
