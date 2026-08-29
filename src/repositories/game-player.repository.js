import * as R from "ramda";
import { GamePlayer } from "../models/game-player.model.js";

// Capa de acceso a datos de participacion en juegos (GamePlayer).
// Representa la relacion many-to-many entre Usuarios y Juegos.

const toPlainObject = (instance) => (instance ? instance.toJSON() : null);

export const addPlayerToGame = async (gameId, userId) => {
  const participation = await GamePlayer.create({ gameId, userId });
  return toPlainObject(participation);
};

export const removePlayerFromGame = async (gameId, userId) => {
  const rowsDeleted = await GamePlayer.destroy({ where: { gameId, userId } });
  return rowsDeleted > 0;
};

export const findPlayersByGame = async (gameId) => {
  // Gap 5: orden por joinedAt ASC -> el orden de turno del reparto (Req. 1)
  // coincide con el "jugador actual" de getCurrentPlayer (el que llego primero).
  const participations = await GamePlayer.findAll({
    where: { gameId },
    order: [["joinedAt", "ASC"]],
  });
  return R.map(toPlainObject, participations);
};

export const findParticipation = async (userId, gameId) => {
  const participation = await GamePlayer.findOne({ where: { userId, gameId } });
  return toPlainObject(participation);
};

export const markPlayerReady = async (gameId, userId) => {
  const [updatedRows] = await GamePlayer.update(
    { isReady: true },
    { where: { gameId, userId } }
  );
  return updatedRows > 0;
};

// H35: quitar el "listo" (quien se marco por error puede desmarcarse).
export const unmarkPlayerReady = async (gameId, userId) => {
  const [updatedRows] = await GamePlayer.update(
    { isReady: false },
    { where: { gameId, userId } }
  );
  return updatedRows > 0;
};

export const areAllPlayersReady = async (gameId) => {
  const total = await GamePlayer.count({ where: { gameId } });
  const ready = await GamePlayer.count({ where: { gameId, isReady: true } });
  return total > 0 && total === ready;
};

export const countPlayersInGame = async (gameId) => {
  return GamePlayer.count({ where: { gameId } });
};
