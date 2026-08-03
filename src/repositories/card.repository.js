import { Card } from "../models/index.js";

// Capa de acceso a datos: unico lugar donde se habla directamente con Sequelize.
// Cada funcion retorna datos "planos" (toJSON) para no exponer instancias de Sequelize
// hacia las capas superiores.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

export const createCard = async (cardData) => {
  const card = await Card.create(cardData);
  return toPlainObject(card);
};

export const findAllCards = async () => {
  const cards = await Card.findAll();
  return cards.map(toPlainObject);
};

export const findCardById = async (id) => {
  const card = await Card.findByPk(id);
  return toPlainObject(card);
};

export const updateCardById = async (id, cardData) => {
  const card = await Card.findByPk(id);
  if (!card) return null;

  const updatedCard = await card.update(cardData);
  return toPlainObject(updatedCard);
};

export const deleteCardById = async (id) => {
  const card = await Card.findByPk(id);
  if (!card) return false;

  await card.destroy();
  return true;
};
