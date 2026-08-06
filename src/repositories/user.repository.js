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

export const findUserByUsername = async (username) => {
  const user = await User.findOne({ where: { username } });
  return toPlainObject(user);
};

export const findUserByEmail = async (email) => {
  const user = await User.findOne({ where: { email } });
  return toPlainObject(user);
};
