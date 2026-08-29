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

import { getState, saveState, appendToHistory, withGameLock } from "../repositories/game-state.repository.js";
import { validateUnoChallenge } from "../validators/uno-call.validator.js";
import { applyDraw } from "./turn.service.js";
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
  // H30: mutex por partida (serializa con playCard/drawCard/leave).
  const result = await withGameLock(gameId, () =>
    Either.pipe(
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
    )
  );

  return toContract(result);
};

/**
 * Desafia a un jugador por NO haber dicho UNO (Req. 5).
 * Valido cuando el desafiado tiene EXACTAMENTE 1 carta y no la declaro
 * (unoCalled false). Si es valido, la PENALIDAD es robar 2 cartas.
 *
 * DRY: el robo de penalidad reutiliza applyDraw() (la misma mecanica de
 * drawCard del Req. 3) sin duplicar la logica de reciclaje del mazo.
 * La penalidad NO avanza el turno (solo el robo voluntario lo hace).
 *
 * Validaciones en orden (cortocircuitan ante el primer fallo):
 *   1. 400 - challengedUserId valido (validator puro).
 *   2. 409 - existe una partida repartida.
 *   3. 400 - no puede desafiarse a si mismo.
 *   4. 400 - el desafiado tiene exactamente 1 carta.
 *   5. 400 - el desafiado NO dijo UNO.
 *   6. Efecto: penalidad de 2 cartas.
 * @param {number|string} gameId
 * @param {number} challengerId - quien desafia (req.user.userId).
 * @param {number} challengedUserId - a quien desafian (body).
 */
export const challengeUno = async (gameId, challengerId, challengedUserId) => {
  // H30: mutex por partida (serializa con playCard/drawCard/leave).
  const result = await withGameLock(gameId, () =>
    Either.pipe(
      Either.fromValidation(validateUnoChallenge({ challengedUserId }), 400),
      () => {
        const state = getState(gameId);
        return state
          ? ok(state)
          : fail(409, ["Aun no se ha repartido el mazo de este juego."]);
      },
      (state) =>
        challengerId !== challengedUserId
          ? ok(state)
          : fail(400, ["No puedes desafiarte a ti mismo."]),
      (state) => {
        const handLength = (state.hands[challengedUserId] || []).length;
        return handLength === 1
          ? ok(state)
          : fail(400, ["Solo se puede desafiar a quien tenga 1 carta."]);
      },
      (state) =>
        state.unoCalled[challengedUserId]
          ? fail(400, ["El jugador ya dijo UNO."])
          : ok(state),
      (state) => {
        // Efecto: el desafiado roba 2 cartas de penalidad (applyDraw, DRY).
        const { nextState, drawnCards } = applyDraw(state, challengedUserId, 2);

        saveState(gameId, {
          ...nextState,
          // Req. 10: historial inmutable (appendToHistory, DRY).
          turnHistory: appendToHistory(nextState.turnHistory, {
            type: "challenge",
            challengerId,
            challengedUserId,
            cards: drawnCards,
            at: new Date().toISOString(),
          }),
        });

        return ok({
          message: "Challenge successful",
          challenged: challengedUserId,
          penalty_cards: drawnCards.length,
        });
      }
    )
  );

  return toContract(result);
};
