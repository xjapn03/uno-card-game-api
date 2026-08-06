import * as R from "ramda";
import { ForeignKeyConstraintError } from "sequelize";
import { Score } from "../models/score.model.js";
import { ForeignKeyViolationError } from "../errors/index.js";

// Capa de acceso a datos: unico lugar donde se habla directamente con Sequelize.
// Cada funcion retorna datos "planos" (toJSON) para no exponer instancias de Sequelize
// hacia las capas superiores.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

const FK_MESSAGES = {
  scores_playerId_fkey: "El jugador especificado (playerId) no existe.",
  scores_gameId_fkey: "El juego especificado (gameId) no existe.",
};

// Traduce errores especificos del ORM a errores de dominio.
// Como Score tiene dos llaves foraneas, el mensaje depende de la constraint violada.
const translateForeignKeyError = async (operation) => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ForeignKeyConstraintError) {
      const message = FK_MESSAGES[error.index] || "El recurso referenciado no existe.";
      throw new ForeignKeyViolationError(message);
    }
    throw error;
  }
};

export const createScore = async (scoreData) => {
  const score = await translateForeignKeyError(() => Score.create(scoreData));
  return toPlainObject(score);
};

export const findAllScores = async () => {
  const scores = await Score.findAll();
  return R.map(toPlainObject, scores);
};

export const findScoresByGame = async (gameId) => {
  const scores = await Score.findAll({ where: { gameId } });
  return R.map(toPlainObject, scores);
};

export const findScoreById = async (id) => {
  const score = await Score.findByPk(id);
  return toPlainObject(score);
};

export const updateScoreById = async (id, scoreData) => {
  const score = await Score.findByPk(id);
  if (!score) return null;

  const updatedScore = await translateForeignKeyError(() => score.update(scoreData));
  return toPlainObject(updatedScore);
};

export const deleteScoreById = async (id) => {
  const score = await Score.findByPk(id);
  if (!score) return false;

  await score.destroy();
  return true;
};
