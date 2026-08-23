// Capa de logica de negocio de FIN DE JUEGO (Req. 7).
//
// Cuando un jugador juega su ultima carta (mano vacia), la partida termina:
//   - se detecta al ganador con el GENERADOR findWinner,
//   - se calcula el puntaje UNO estandar (cardScore / calculateScores),
//   - se persiste games.status = "finished" y un score en la BD,
//   - se guarda el estado final en memoria (winnerId, scores).
//
// checkAndFinishGame se invoca AUTOMATICAMENTE al final de playCard.

import { updateGameById } from "../repositories/game.repository.js";
import { findPlayerByUserId } from "../repositories/player.repository.js";
import { createScore } from "../repositories/score.repository.js";
import { saveState } from "../repositories/game-state.repository.js";

/**
 * GENERADOR (Req. 7): recorre los jugadores en orden de turno y "entrega"
 * (yield) al primero cuya mano este vacia (es decir, el ganador).
 *
 * POR QUE UN GENERADOR: solo interesa el PRIMER jugador sin cartas; con
 * .next() cortamos en el hallazgo sin recorrer al resto (iteracion perezosa).
 * @param {Object} state - estado de la partida (hands, playersOrder).
 * @yields {number} userId del jugador ganador.
 */
export function* findWinner(state) {
  for (const playerId of state.playersOrder) {
    if ((state.hands[playerId] || []).length === 0) {
      yield playerId;
    }
  }
}

// Puntaje UNO estandar por tipo de carta.
const SCORE_BY_VALUE = { skip: 20, reverse: 20, draw2: 20, wild: 50, wild4: 50 };

/**
 * Funcion pura: valor en puntos de una carta.
 * Numeros valen su numero; Skip/Reverse/Draw Two valen 20; comodines valen 50.
 * @param {{color,value}} card
 * @returns {number}
 */
export const cardScore = (card) => {
  const numeric = Number.parseInt(card.value, 10);
  return Number.isNaN(numeric) ? SCORE_BY_VALUE[card.value] || 0 : numeric;
};

/**
 * Funcion pura: calcula el puntaje que recibe el ganador = suma de los valores
 * de las cartas de TODOS los demas jugadores (regla UNO estandar).
 * @param {Object} state
 * @param {number} winnerId
 * @returns {{ winnerId: number, total: number }}
 */
export const calculateScores = (state, winnerId) => {
  const total = state.playersOrder
    .filter((id) => id !== winnerId)
    .reduce(
      (acc, id) => acc + (state.hands[id] || []).reduce((sum, card) => sum + cardScore(card), 0),
      0
    );

  return { winnerId, total };
};

/**
 * Verifica si hay ganador y, de haberlo, finaliza la partida (Req. 7).
 * Se invoca al final de playCard.
 * @param {number|string} gameId
 * @param {Object} state - estado tras la ultima jugada (puede tener ganador).
 * @returns {Promise<{gameOver: boolean, winnerId?: number, total?: number}>}
 */
export const checkAndFinishGame = async (gameId, state) => {
  const winnerId = findWinner(state).next().value;
  if (!winnerId) return { gameOver: false };

  const { total } = calculateScores(state, winnerId);

  // Persistir el resultado final en la BD (games.status -> finished + score).
  await updateGameById(gameId, { status: "finished" });
  const player = await findPlayerByUserId(winnerId);
  if (player) {
    await createScore({ playerId: player.id, gameId: Number(gameId), score: total });
  }

  // Guardar el estado final en memoria para consultas (Req. 8).
  saveState(gameId, { ...state, status: "finished", winnerId, scores: total });

  return { gameOver: true, winnerId, total };
};
