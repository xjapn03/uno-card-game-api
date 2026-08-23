// Capa de logica de negocio de la llamada "UNO" (Req. 4 y 5).
//
// sayUno(gameId, userId): un jugador declara UNO cuando le queda exactamente
//   1 carta. Marca unoCalled[userId] = true en el estado en memoria.
// monitorUnoCalls(state): GENERADOR que recorre los jugadores y "entrega"
//   (yield) a quienes tienen 1 carta pero NO la declararon. Es la base del
//   desafio (Req. 5): cualquier jugador puede pedir verificar.
//
// TECNICA - GENERADOR (justificacion para la sustentacion):
//   El monitoreo es perezoso: si solo interesa SABER si existe alguien que no
//   dijo UNO, cortamos en el primer yield con .next() sin recorrer el resto.
//   Con un .filter se recorrerian todos los jugadores siempre.

import { getState, saveState } from "../repositories/game-state.repository.js";
import { Either } from "../monads/either.monad.js";
import { ok, fail, toContract } from "../monads/result.js";

/**
 * GENERADOR de monitoreo: detecta jugadores con 1 carta que no dijeron UNO.
 * @param {Object} state - estado de la partida (hands, unoCalled, playersOrder).
 * @yields {number} userId de cada jugador en falta.
 */
export function* monitorUnoCalls(state) {
  for (const playerId of state.playersOrder) {
    const handLength = (state.hands[playerId] || []).length;
    if (handLength === 1 && !state.unoCalled[playerId]) {
      yield playerId;
    }
  }
}

/**
 * Declara UNO por el jugador autenticado (Req. 4).
 * Regla: solo puede declarar quien tenga exactamente 1 carta en la mano.
 * Validaciones en orden (cortocircuitan ante el primer fallo):
 *   1. 409 - existe una partida repartida.
 *   2. 400 - al jugador le queda exactamente 1 carta.
 * @param {number|string} gameId
 * @param {number} userId - jugador autenticado (req.user.userId).
 */
export const sayUno = async (gameId, userId) => {
  const result = await Either.pipe(
    ok(gameId),
    (id) => {
      const state = getState(id);
      return state
        ? ok(state)
        : fail(409, ["Aun no se ha repartido el mazo de este juego."]);
    },
    (state) => {
      const handLength = (state.hands[userId] || []).length;
      return handLength === 1
        ? ok(state)
        : fail(400, ["Solo puedes decir UNO cuando te queda 1 carta."]);
    },
    (state) => {
      // efecto: marcar la declaracion (inmutable, con spread).
      saveState(gameId, { ...state, unoCalled: { ...state.unoCalled, [userId]: true } });
      return ok({ message: "UNO said successfully" });
    }
  );

  return toContract(result);
};
