// Capa de logica de negocio de TURNOS (Req. 2, 3 y 6).
//
// playCard valida y aplica una jugada sobre el estado en memoria que crea el
// reparto (game-state.repository.js). La regla "esta carta es jugable?" vive
// en card-play.validator.js (funcion pura); el service SOLO orquesta con el
// Monad Either: cada paso valida una condicion y el primer Left cortocircuita.
//
// El avance de turno actual es secuencial simple ((index+1) % n). Req. 6
// extiende este comportamiento con las cartas Skip/Reverse.

import { getState, saveState } from "../repositories/game-state.repository.js";
import { isCardPlayable } from "../validators/card-play.validator.js";
import { Either } from "../monads/either.monad.js";
import { ok, fail, toContract } from "../monads/result.js";

/**
 * Remueve la primera copia de la carta { color, value } de una mano.
 * INMUTABLE: devuelve un array nuevo; no toca la mano original.
 * Devuelve null si la carta no estaba (para distinguir del array vacio).
 * @param {Array<{color,value}>} hand
 * @param {{color,value}} card
 * @returns {Array|null}
 */
const removeCardFromHand = (hand, card) => {
  const index = hand.findIndex((c) => c.color === card.color && c.value === card.value);
  if (index === -1) return null;
  return hand.filter((_, i) => i !== index);
};

/**
 * Juega una carta del jugador autenticado (Req. 2).
 * Validaciones en orden (cortocircuitan ante el primer fallo):
 *   1. 409 - existe una partida repartida (estado en memoria).
 *   2. 403 - es el turno del jugador.
 *   3. 400 - la carta esta en la mano.
 *   4. 400 - la carta es jugable sobre la carta superior (validator puro).
 *   5. Efecto: mover carta de mano a descarte, registrar en historial y
 *      avanzar el turno secuencialmente.
 * @param {number|string} gameId
 * @param {number} userId - jugador autenticado (req.user.userId).
 * @param {{color,value}} cardPlayed - carta a jugar.
 */
export const playCard = async (gameId, userId, cardPlayed) => {
  const result = await Either.pipe(
    ok(gameId),
    // paso 1: la partida debe tener estado repartido.
    (id) => {
      const state = getState(id);
      return state
        ? ok({ state, userId, cardPlayed })
        : fail(409, ["Aun no se ha repartido el mazo de este juego."]);
    },
    // paso 2: es el turno de este jugador.
    ({ state }) => {
      const currentPlayer = state.playersOrder[state.currentIndex];
      return currentPlayer === userId
        ? ok({ state, userId, cardPlayed })
        : fail(403, ["No es tu turno."]);
    },
    // paso 3: la carta debe existir en la mano del jugador.
    ({ state }) => {
      const hand = state.hands[userId] || [];
      const newHand = removeCardFromHand(hand, cardPlayed);
      return newHand
        ? ok({ state, newHand, userId, cardPlayed })
        : fail(400, ["No tienes esa carta en tu mano."]);
    },
    // paso 4: la carta debe ser jugable sobre la superior (validator puro).
    ({ state, newHand }) => {
      const topCard = state.discardPile[state.discardPile.length - 1] || null;
      return isCardPlayable(cardPlayed, topCard)
        ? ok({ state, newHand, userId, cardPlayed })
        : fail(400, ["La carta no se puede jugar sobre la carta actual."]);
    },
    // paso 5: aplicar el efecto de la jugada (composicion inmutable de estado).
    ({ state, newHand }) => {
      const nextIndex = (state.currentIndex + 1) % state.playersOrder.length;

      saveState(gameId, {
        ...state,
        hands: { ...state.hands, [userId]: newHand }, // mano sin la carta jugada
        discardPile: [...state.discardPile, cardPlayed], // carta pasa a descarte
        turnHistory: [
          ...state.turnHistory,
          { type: "play", userId, card: cardPlayed, at: new Date().toISOString() },
        ],
        currentIndex: nextIndex, // avanza el turno (Req. 6 lo extiende)
      });

      return ok({ message: "Card played successfully" });
    }
  );

  return toContract(result);
};
