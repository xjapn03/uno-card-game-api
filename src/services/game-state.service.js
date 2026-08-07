import { findGameById } from "../repositories/game.repository.js";
import { findPlayersByGame } from "../repositories/game-player.repository.js";
import { findUserById } from "../repositories/user.repository.js";
import { findPlayerById } from "../repositories/player.repository.js";
import { findLatestCardByGame } from "../repositories/card.repository.js";
import { findScoresByGame } from "../repositories/score.repository.js";

// Capa de logica de negocio de consultas de estado del juego.
// Son funciones de solo lectura que resuelven ids a nombres de usuario.

const gameNotFound = () => ({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

export const getGameStatus = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  return { success: true, data: { game_id: game.id, state: game.status } };
};

export const getPlayersInGame = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  const participations = await findPlayersByGame(gameId);
  const players = [];

  for (const participation of participations) {
    const user = await findUserById(participation.userId);
    if (user) players.push(user.username);
  }

  return { success: true, data: { game_id: game.id, players } };
};

export const getCurrentPlayer = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  const participations = await findPlayersByGame(gameId);
  if (participations.length === 0) {
    return { success: true, data: { game_id: game.id, current_player: null } };
  }

  // El jugador actual es el que se unio primero (menor joinedAt).
  const first = participations.reduce((acc, participation) =>
    new Date(participation.joinedAt) < new Date(acc.joinedAt) ? participation : acc
  );

  const user = await findUserById(first.userId);
  return {
    success: true,
    data: { game_id: game.id, current_player: user ? user.username : null },
  };
};

export const getTopCard = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  const topCard = await findLatestCardByGame(gameId);
  return {
    success: true,
    data: {
      game_id: game.id,
      top_card: topCard ? { color: topCard.color, value: topCard.value } : null,
    },
  };
};

export const getGameScores = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  const scores = await findScoresByGame(gameId);
  const scoresByPlayer = {};

  for (const score of scores) {
    const player = await findPlayerById(score.playerId);
    if (!player) continue;

    const user = await findUserById(player.userId);
    const key = user ? user.username : `player-${player.id}`;
    scoresByPlayer[key] = (scoresByPlayer[key] || 0) + score.score;
  }

  return { success: true, data: { game_id: game.id, scores: scoresByPlayer } };
};
