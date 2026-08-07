import * as R from "ramda";
import { ForeignKeyConstraintError } from "sequelize";
import { Card } from "../models/card.model.js";
import { ForeignKeyViolationError } from "../errors/index.js";

// Capa de acceso a datos: unico lugar donde se habla directamente con Sequelize.
// Cada funcion retorna datos "planos" (toJSON) para no exponer instancias de Sequelize
// hacia las capas superiores.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

// Traduce errores especificos del ORM a errores de dominio.
// Los errores desconocidos se re-lanzan para no ocultar fallos reales.
const translateForeignKeyError = async (operation) => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ForeignKeyConstraintError) {
      throw new ForeignKeyViolationError("El juego especificado (gameId) no existe.");
    }
    throw error;
  }
};

export const createCard = async (cardData) => {
  const card = await translateForeignKeyError(() => Card.create(cardData));
  return toPlainObject(card);
};

export const findAllCards = async () => {
  const cards = await Card.findAll();
  return R.map(toPlainObject, cards);
};

// Carta mas reciente de un juego: representa la carta superior de la pila de descartes.
export const findLatestCardByGame = async (gameId) => {
  const card = await Card.findOne({
    where: { gameId },
    order: [["id", "DESC"]],
  });
  return toPlainObject(card);
};

export const findCardById = async (id) => {
  const card = await Card.findByPk(id);
  return toPlainObject(card);
};

export const updateCardById = async (id, cardData) => {
  const card = await Card.findByPk(id);
  if (!card) return null;

  const updatedCard = await translateForeignKeyError(() => card.update(cardData));
  return toPlainObject(updatedCard);
};

export const deleteCardById = async (id) => {
  const card = await Card.findByPk(id);
  if (!card) return false;

  await card.destroy();
  return true;
};
