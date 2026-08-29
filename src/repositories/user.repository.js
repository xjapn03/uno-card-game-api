import * as R from "ramda";
import { User } from "../models/user.model.js";

// Capa de acceso a datos: unico lugar donde se habla directamente con Sequelize.
// Cada funcion retorna datos "planos" (toJSON) para no exponer instancias de Sequelize
// hacia las capas superiores.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

export const createUser = async (userData) => {
  const user = await User.create(userData);
  return toPlainObject(user);
};

export const findUserById = async (id) => {
  const user = await User.findByPk(id);
  return toPlainObject(user);
};

// H9: resuelve N usernames con UNA query (WHERE id IN (...)). Los endpoints
// /state, /players y /scores hacian un findUserById por jugador (N+1).
export const findUsersByIds = async (ids) => {
  if (!ids || ids.length === 0) return [];
  const users = await User.findAll({ where: { id: ids } });
  return R.map(toPlainObject, users);
};

export const findUserByUsername = async (username) => {
  const user = await User.findOne({ where: { username } });
  return toPlainObject(user);
};

export const findUserByEmail = async (email) => {
  const user = await User.findOne({ where: { email } });
  return toPlainObject(user);
};
