import { findGameById } from "../repositories/game.repository.js";
import { findPlayersByGame } from "../repositories/game-player.repository.js";
import { findUserById } from "../repositories/user.repository.js";
import { findPlayerById } from "../repositories/player.repository.js";
import { findLatestCardByGame } from "../repositories/card.repository.js";
import { findScoresByGame } from "../repositories/score.repository.js";
import { getState } from "../repositories/game-state.repository.js";

// Capa de logica de negocio de consultas de estado del juego.
// Son funciones de solo lectura que resuelven ids a nombres de usuario.

const gameNotFound = () => ({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

// H25: el historial PUBLICO no debe exponer las cartas robadas por otros
// jugadores. Las entradas "draw" se publican sin el campo card.
const publicTurnHistory = (history) =>
  (history ?? []).map((entry) => {
    if (entry.type !== "draw") return entry;
    const { card: _card, ...rest } = entry;
    return rest;
  });

export const getGameStatus = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  // Req. 8: si la partida ya fue repartida (estado en memoria), el endpoint
  // GET /state devuelve el estado completo PUBLICO: turno actual, direccion,
  // conteo de cartas por jugador (NO las cartas ajenas: eso es Req. 9),
  // carta superior, mazo restante, historial y ganador si termino.
  const memory = getState(gameId);
  if (!memory) {
    return { success: true, data: { game_id: game.id, state: game.status } };
  }

  const currentPlayerId = memory.playersOrder[memory.currentIndex];
  const currentUser = currentPlayerId ? await findUserById(currentPlayerId) : null;

  const players = {};
  for (const playerId of memory.playersOrder) {
    const user = await findUserById(playerId);
    if (!user) continue;
    players[user.username] = {
      cards: (memory.hands[playerId] || []).length,
      uno_called: Boolean(memory.unoCalled[playerId]),
    };
  }

  const winnerUser = memory.winnerId ? await findUserById(memory.winnerId) : null;

  // Req. 11: el score final se expone como { username: total } (mismo formato
  // que GET /scores). Se usa ?? (no ||) para que un score de 0 no se pierda.
  const scores =
    memory.winnerId !== undefined && memory.scores !== undefined
      ? { [winnerUser ? winnerUser.username : `player-${memory.winnerId}`]: memory.scores }
      : null;

  return {
    success: true,
    data: {
      game_id: game.id,
      state: game.status,
      current_player: currentUser ? currentUser.username : null,
      direction: memory.direction,
      players,
      top_card: memory.discardPile[memory.discardPile.length - 1] || null,
      deck_remaining: memory.deck.length,
      turn_history: publicTurnHistory(memory.turnHistory),
      winner: winnerUser ? winnerUser.username : null,
      scores,
      active_color: memory.activeColor ?? null,
    },
  };
};

export const getPlayersInGame = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  // Ajuste de integracion con el frontend: el roster incluye user_id e
  // is_ready (la sala de espera los necesita), ademas del username.
  const participations = await findPlayersByGame(gameId);
  const players = [];

  for (const participation of participations) {
    const user = await findUserById(participation.userId);
    if (user) {
      players.push({
        user_id: user.id,
        user: user.username,
        is_ready: Boolean(participation.isReady),
      });
    }
  }

  return { success: true, data: { game_id: game.id, players } };
};

export const getCurrentPlayer = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  // Gap 4: si hay partida en memoria, el jugador real es playersOrder[currentIndex].
  const memory = getState(gameId);
  if (memory) {
    const currentPlayerId = memory.playersOrder[memory.currentIndex];
    const user = currentPlayerId ? await findUserById(currentPlayerId) : null;
    return {
      success: true,
      data: { game_id: game.id, current_player: user ? user.username : null },
    };
  }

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

  // Gap 4: con partida en memoria, la carta superior real es la ultima de la
  // pila de descarte; la tabla "cards" solo guarda historico.
  const memory = getState(gameId);
  if (memory) {
    const topCard = memory.discardPile[memory.discardPile.length - 1] || null;
    return {
      success: true,
      data: { game_id: game.id, top_card: topCard ? { color: topCard.color, value: topCard.value } : null },
    };
  }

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

  // Req. 11: si la partida TERMINO en memoria, la fuente de verdad es el estado
  // (winnerId + scores), igual que /state. Si no, cae a la BD historica.
  const memory = getState(gameId);
  if (memory && memory.winnerId !== undefined && memory.scores !== undefined) {
    const winner = await findUserById(memory.winnerId);
    const key = winner ? winner.username : `player-${memory.winnerId}`;
    return { success: true, data: { game_id: game.id, scores: { [key]: memory.scores } } };
  }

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

/**
 * Req. 9: devuelve la mano del JUGADOR AUTENTICADO (req.user.userId).
 * Regla de autorizacion: nunca se acepta un "player" del cliente; el service
 * solo conoce el userId del token. Asi no se pueden ver manos ajenas.
 * @param {number|string} gameId
 * @param {number} userId - del token (req.user.userId).
 */
export const getPlayerHand = async (gameId, userId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  const state = getState(gameId);
  if (!state) {
    return {
      success: false,
      statusCode: 409,
      errors: ["Aun no se ha repartido el mazo de este juego."],
    };
  }

  const hand = state.hands[userId];
  if (!hand) {
    return {
      success: false,
      statusCode: 404,
      errors: ["El jugador no participa en este juego."],
    };
  }

  return { success: true, data: { game_id: game.id, user_id: userId, count: hand.length, hand } };
};

/**
 * Req. 10: devuelve el historial de movimientos de la partida en memoria.
 * Cada accion (jugar, robar, decir UNO, desafiar) agrega una entrada al
 * historial del estado; aqui se expone en orden cronologico.
 * @param {number|string} gameId
 */
export const getGameHistory = async (gameId) => {
  const game = await findGameById(gameId);
  if (!game) return gameNotFound();

  const state = getState(gameId);
  if (!state) {
    return {
      success: false,
      statusCode: 409,
      errors: ["Aun no se ha repartido el mazo de este juego."],
    };
  }

  return { success: true, data: { game_id: game.id, turn_history: publicTurnHistory(state.turnHistory) } };
};
