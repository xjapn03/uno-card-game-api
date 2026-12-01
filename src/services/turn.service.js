// Capa de logica de negocio de TURNOS (Req. 2, 3 y 6).
//
// playCard valida y aplica una jugada sobre el estado en memoria que crea el
// reparto (game-state.repository.js). La regla "esta carta es jugable?" vive
// en card-play.validator.js (funcion pura); el service SOLO orquesta con el
// Monad Either: cada paso valida una condicion y el primer Left cortocircuita.
//
// El avance de turno actual es secuencial simple ((index+1) % n). Req. 6
// extiende este comportamiento con las cartas Skip/Reverse.

import { getState, saveState, appendToHistory, withGameLock } from "../repositories/game-state.repository.js";
import { isCardPlayable, VALID_CARD_COLORS } from "../validators/card-play.validator.js";
import { shuffleDeck } from "./deck.service.js";
import { checkAndFinishGame } from "./game-status.service.js";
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
 * FUNCION PURA (Req. 6): calcula el siguiente turno a partir del estado y de
 * la carta que se acaba de jugar (si hubo). Devuelve un estado NUEVO.
 *
 * Reglas de avance (reglas UNO estandar):
 *   - carta normal : avanza 1 en la direccion actual.
 *   - carta "skip" : avanza 2 (salta al jugador siguiente).
 *   - carta "reverse": invierte la direccion y avanza 1.
 *   - cartas "draw2"/"wild4" (Gap 3): saltan al siguiente como un Skip; la
 *     penalidad de robar cartas la aplica playCard antes de llamar a endTurn.
 *
 * La aritmetica usa modulo sobre playersOrder y suma n para manejar indices
 * negativos cuando la direccion es antihoraria:
 *   (currentIndex + paso * direction + n) % n
 *
 * Es pura: no muta el estado de entrada, solo lo recibe y devuelve el nuevo.
 * @param {Object} state - estado actual (currentIndex, direction, playersOrder).
 * @param {{color,value}|null} [playedCard=null] - carta jugada (null al robar).
 * @returns {Object} estado con currentIndex y direction actualizados.
 */
export const endTurn = (state, playedCard = null) => {
  const n = state.playersOrder.length;
  if (n === 0) return { ...state };

  // Skip, Draw Two y Wild Draw Four hacen que el siguiente pierda el turno.
  const SKIP_VALUES = new Set(["skip", "draw2", "wild4"]);
  const step = SKIP_VALUES.has(playedCard?.value) ? 2 : 1;
  const direction = playedCard?.value === "reverse" ? -state.direction : state.direction;
  const nextIndex = (state.currentIndex + step * direction + n) % n;

  return { ...state, currentIndex: nextIndex, direction };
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
export const playCard = async (gameId, userId, cardPlayed, chosenColor) => {
  // H30: mutex por partida — dos eventos concurrentes no pueden validar contra
  // el mismo estado viejo (evita doble fin de partida / doble score).
  const result = await withGameLock(gameId, () =>
    Either.pipe(
      ok(gameId),
      // paso 0: la carta es obligatoria (evita crash con body/evento vacio).
      // Devuelve ok(gameId) para no reemplazar el valor que fluye por la pipeline.
      () =>
        cardPlayed && cardPlayed.color && cardPlayed.value
          ? ok(gameId)
          : fail(400, ["La carta es obligatoria."]),
      // paso 1: la partida debe tener estado repartido y no estar terminada.
      (id) => {
        const state = getState(id);
        if (!state) return fail(409, ["Aun no se ha repartido el mazo de este juego."]);
        if (state.status === "finished") return fail(409, ["La partida ya termino."]);
        return ok({ state, userId, cardPlayed });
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
    // Si la superior es un comodin, se valida contra el color activo elegido.
    // H28: un comodin exige chosenColor valido — sin el, activeColor quedaria
    // null y el siguiente jugador podria tirar CUALQUIER carta sobre el.
    ({ state, newHand }) => {
      if (cardPlayed.color === "wild" && !VALID_CARD_COLORS.includes(chosenColor)) {
        return fail(400, ["Debes elegir un color al jugar un comodin."]);
      }
      const topCard = state.discardPile[state.discardPile.length - 1] || null;
      return isCardPlayable(cardPlayed, topCard, state.activeColor)
        ? ok({ state, newHand, userId, cardPlayed })
        : fail(400, ["La carta no se puede jugar sobre la carta actual."]);
    },
    // paso 5: aplicar el efecto de la jugada (composicion inmutable de estado).
    async ({ state, newHand }) => {
      // Color activo resultante: si se jugo un comodin, el color elegido
      // (chosenColor); si no, el color de la carta jugada.
      const activeColor = cardPlayed.color === "wild" ? (chosenColor ?? null) : cardPlayed.color;

      // Estado tras jugar la carta, ANTES de avanzar el turno.
      const afterPlay = {
        ...state,
        activeColor,
        hands: { ...state.hands, [userId]: newHand }, // mano sin la carta jugada
        discardPile: [...state.discardPile, cardPlayed], // carta pasa a descarte
        // Req. 4: al jugar, la mano cambia -> la declaracion de UNO se resetea
        // (vuelve a aplicarse solo si la mano queda en 1 carta).
        unoCalled: { ...state.unoCalled, [userId]: false },
        // Req. 10: historial inmutable (appendToHistory, DRY).
        turnHistory: appendToHistory(state.turnHistory, {
          type: "play",
          userId,
          card: cardPlayed,
          at: new Date().toISOString(),
        }),
      };

      // Req. 7: si el jugador se quedo sin cartas, la partida TERMINA aqui.
      // checkAndFinishGame detecta al ganador (generador), persiste games.status
      // = "finished" + el score en la BD y guarda el estado final.
      if ((afterPlay.hands[userId] || []).length === 0) {
        const { gameOver, winnerId, total } = await checkAndFinishGame(gameId, afterPlay);
        return ok({
          message: "Card played successfully",
          game_over: gameOver,
          winner: winnerId,
          score: total,
        });
      }

      // Gap 3: Draw Two / Wild Draw Four -> el siguiente jugador roba la
      // penalidad (applyDraw, DRY) y pierde su turno (endTurn lo salta).
      const PENALTY_BY_CARD = { draw2: 2, wild4: 4 };
      const penalty = PENALTY_BY_CARD[cardPlayed?.value];

      let finalState = afterPlay;
      let penaltyInfo;
      if (penalty) {
        const n = finalState.playersOrder.length;
        const skippedIndex = (finalState.currentIndex + finalState.direction + n) % n;
        const skippedId = finalState.playersOrder[skippedIndex];
        const { nextState, drawnCards } = applyDraw(finalState, skippedId, penalty);
        finalState = nextState;
        // Ajuste frontend: informar quien roba la penalidad y cuantas cartas
        // (las cartas se entregan PRIVADAS por socket via hand-updated).
        penaltyInfo = { user_id: skippedId, card_count: drawnCards.length };
      }

      // Req. 6: el fin de turno lo calcula endTurn (pura), aplicando los
      // efectos Skip/Reverse/Draw2/Wild4 segun la carta jugada.
      saveState(gameId, endTurn(finalState, cardPlayed));

      return ok({ message: "Card played successfully", penalty: penaltyInfo });
    }
    )
  );

  return toContract(result);
};

/**
 * GENERADOR (Req. 3): recorre la mano y va "entregando" (yield) una a una las
 * cartas jugables contra la carta superior.
 *
 * POR QUE UN GENERADOR (justificacion para la sustentacion):
 *   Es perezoso: si solo nos interesa SABER si hay alguna carta jugable
 *   (hasPlayableCard), detenemos la iteracion en el PRIMER yield con .next()
 *   y no recorremos el resto de la mano. Con un .filter normal recorreriamos
 *   todo el array aunque la primera carta ya fuera valida.
 *
 * `activeColor`: si la carta superior es un comodin, una carta (no comodin)
 * solo es jugable cuando su color coincide con el color activo elegido. Pasar
 * el color activo evita que una carta de otro color se considere jugable
 * sobre un comodin (fix: el robo quedaba bloqueado con un wild en la pila).
 * @param {Array<{color,value}>} hand
 * @param {{color,value}|null} topCard
 * @param {string|null} [activeColor=null]
 */
export function* findPlayableCards(hand, topCard, activeColor) {
  for (const card of hand) {
    if (isCardPlayable(card, topCard, activeColor)) {
      yield card;
    }
  }
}

/**
 * Devuelve true si la mano tiene al menos una carta jugable.
 * Usa el generador de forma perezosa: .next().done es false apenas encuentra
 * la primera coincidencia (no recorre toda la mano si no hace falta).
 * @param {Array<{color,value}>} hand
 * @param {{color,value}|null} topCard
 * @param {string|null} [activeColor=null]
 */
export const hasPlayableCard = (hand, topCard, activeColor) =>
  !findPlayableCards(hand, topCard, activeColor).next().done;

/**
 * Si el mazo esta vacio, recicla la pila de descarte como nuevo mazo:
 * todas las cartas EXCEPTO la superior se devuelven mezcladas (Fisher-Yates)
 * como mazo; la superior se conserva como carta de referencia del descarte.
 * @param {Array<{color,value}>} discardPile
 * @returns {[Array, Array]} [nuevoMazo, nuevoDescarte]
 */
const recycleDiscard = (discardPile) => {
  if (discardPile.length <= 1) return [[], discardPile];
  const topCard = discardPile[discardPile.length - 1];
  return [shuffleDeck(discardPile.slice(0, -1)), [topCard]];
};

/**
 * Aplica robar `count` cartas del mazo. Reutilizada por drawCard (Req. 3) y
 * por la penalidad de challengeUno (Req. 5) -> DRY, una sola implementacion.
 * Recicla la pila de descarte como nuevo mazo si el mazo se agota.
 *
 * PURA: devuelve un estado NUEVO (con spread); no muta ni persiste.
 * NO avanza el turno: eso lo decide quien llama (drawCard avanza,
 * challengeUno no porque la penalidad no cambia el turno).
 * @param {Object} state
 * @param {number} userId
 * @param {number} count
 * @returns {{ nextState: Object, drawnCards: Array }}
 */
export const applyDraw = (state, userId, count) => {
  let deck = state.deck;
  let discardPile = state.discardPile;
  const drawnCards = [];

  for (let i = 0; i < count; i += 1) {
    if (deck.length === 0) {
      const [recycled, newDiscard] = recycleDiscard(discardPile);
      deck = recycled;
      discardPile = newDiscard;
    }
    if (deck.length === 0) break; // no quedan cartas para robar
    const [card, ...rest] = deck;
    drawnCards.push(card);
    deck = rest;
  }

  return {
    drawnCards,
    nextState: {
      ...state,
      deck,
      discardPile,
      hands: { ...state.hands, [userId]: [...(state.hands[userId] || []), ...drawnCards] },
      // Req. 4: al robar la mano crece -> resetea la declaracion de UNO.
      unoCalled: { ...state.unoCalled, [userId]: false },
      // Req. 10: historial inmutable (una entrada por carta robada).
      turnHistory: drawnCards.reduce(
        (acc, card) =>
          appendToHistory(acc, { type: "draw", userId, card, at: new Date().toISOString() }),
        state.turnHistory
      ),
    },
  };
};

/**
 * Roba una carta del mazo (Req. 3). Solo permitido cuando el jugador en turno
 * NO tiene ninguna carta jugable (verificado con el generador). Al robar,
 * la carta entra a la mano y el turno avanza.
 * Validaciones en orden (cortocircuitan ante el primer fallo):
 *   1. 409 - existe una partida repartida.
 *   2. 403 - es el turno del jugador.
 *   3. 409 - el jugador NO debe tener cartas jugables (no se puede forzar robo).
 *   4. 409 - hay cartas disponibles (reciclando el descarte si el mazo se agoto).
 * @param {number|string} gameId
 * @param {number} userId
 */
export const drawCard = async (gameId, userId) => {
  // H30: mutex por partida (misma razon que playCard).
  const result = await withGameLock(gameId, () =>
    Either.pipe(
      ok(gameId),
      (id) => {
        const state = getState(id);
        if (!state) return fail(409, ["Aun no se ha repartido el mazo de este juego."]);
        if (state.status === "finished") return fail(409, ["La partida ya termino."]);
        return ok(state);
      },
    (state) => {
      const currentPlayer = state.playersOrder[state.currentIndex];
      return currentPlayer === userId
        ? ok(state)
        : fail(403, ["No es tu turno."]);
    },
    (state) => {
      const hand = state.hands[userId] || [];
      const topCard = state.discardPile[state.discardPile.length - 1] || null;
      // El color activo importa cuando la superior es un comodin: una carta de
      // otro color NO es jugable, asi que robar es la unica opcion.
      return hasPlayableCard(hand, topCard, state.activeColor)
        ? fail(409, ["Debes jugar una carta jugable en lugar de robar."])
        : ok(state);
    },
    (state) => {
      // paso 4: robar una carta (applyDraw recicla el descarte si el mazo se agoto).
      const { nextState, drawnCards } = applyDraw(state, userId, 1);

      if (drawnCards.length === 0) {
        return fail(409, ["No hay cartas disponibles para robar."]);
      }

      // Req. 6: el robo VOLUNTARIO avanza el turno con endTurn (pura), que
      // respeta la direccion actual. La penalidad del desafio (Req. 5) NO
      // avanza el turno, por eso no pasa por aqui.
      saveState(gameId, endTurn(nextState));

      return ok({ message: "Card drawn successfully", card: drawnCards[0] });
    }
    )
  );

  return toContract(result);
};
