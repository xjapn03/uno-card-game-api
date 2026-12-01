// Capa de logica de negocio del MAZO (Req. 1).
// Contiene:
//   1. buildStandardDeck      -> construye el mazo UNO estandar (funcion pura).
//   2. dealCardsRecursively   -> REPARTE cartas usando RECURSION (funcion pura).
//   3. dealCardsForGame       -> orquesta el reparto completo con el Monad
//                                Either (igual que game-session.service.js).
//
// TECNICA - RECURSION (justificacion para la sustentacion):
//   El reparto es un problema de libro para recursion porque en cada llamada
//   el problema se reduce: repartimos 1 carta a un jugador y avanzamos el
//   indice; al llegar al final de la lista de jugadores reducimos
//   cardsPerPlayer en 1. Hay DOS casos base:
//     - index === players.length -> termino una ronda (una carta a todos),
//       reinicio el indice y bajo cardsPerPlayer.
//     - cardsPerPlayer === 0      -> ya repartimos todas las rondas, devuelvo.
//   Se eligio recursion (no un for anidado) para cumplir con el objetivo de la
//   fase y porque el estado avanza "por pila de llamadas" sin mutar variables.

import { findGameById } from "../repositories/game.repository.js";
import { findPlayersByGame } from "../repositories/game-player.repository.js";
import { getState, saveState, withGameLock } from "../repositories/game-state.repository.js";
import { validateDealRequest } from "../validators/deal.validator.js";
import { Either } from "../monads/either.monad.js";
import { ok, fail, toContract } from "../monads/result.js";

const COLORS = ["red", "yellow", "green", "blue"];
const NUMBERED = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const ACTIONS = ["skip", "reverse", "draw2"];

/**
 * Construye un mazo estandar de UNO (108 cartas) como array de { color, value }.
 * Funcion pura: mismo resultado siempre, sin efectos secundarios.
 * Reparto estandar: por color -> un 0, dos de cada 1-9, dos de cada accion;
 * comodines -> 4 "wild" y 4 "wild4".
 */
export const buildStandardDeck = () => {
  const deck = [];

  for (const color of COLORS) {
    for (const value of NUMBERED) {
      deck.push({ color, value });
      if (value !== "0") deck.push({ color, value }); // el 0 va 1 sola vez
    }
    for (const value of ACTIONS) {
      deck.push({ color, value }); // 2 copias de cada accion
      deck.push({ color, value });
    }
  }

  for (let i = 0; i < 4; i += 1) {
    deck.push({ color: "wild", value: "wild" });
    deck.push({ color: "wild", value: "wild4" });
  }

  return deck;
};

/**
 * Mezcla un mazo con el algoritmo Fisher-Yates (barajado uniforme, O(n)).
 * PURA: trabaja sobre una copia ([...deck]) y devuelve un array nuevo; la
 * entrada no se modifica. Se usa para reciclar la pila de descarte cuando el
 * mazo se agota (Req. 3).
 * @param {Array} deck
 * @returns {Array}
 */
export const shuffleDeck = (deck) => {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

/**
 * Reparte cardsPerPlayer cartas a cada jugador, de forma RECURSIVA y PURA.
 *
 * @param {string[]} players          - ids de jugadores en orden de turno.
 * @param {Array<{color,value}>} deck - mazo (NO se muta: se devuelve el restante).
 * @param {number} cardsPerPlayer     - cartas a repartir a cada jugador.
 * @param {Object} [hands={}]         - acumulador: { playerId: [carta, ...] }.
 * @param {number} [index=0]          - jugador actual en esta ronda.
 * @returns {{ hands: Object, remainingDeck: Array }}
 *
 * POR QUE ES PURA: no modifica `deck` ni `hands`; cada paso construye arrays
 * nuevos ({ ...hands, [player]: playerHand }) y `[card, ...rest]`. La misma
 * entrada siempre produce la misma salida, sin efectos colaterales.
 */
export const dealCardsRecursively = (
  players,
  deck,
  cardsPerPlayer,
  hands = {},
  index = 0
) => {
  // Caso base 2: ya se repartieron todas las rondas -> devolver resultado.
  if (cardsPerPlayer === 0) {
    return { hands, remainingDeck: deck };
  }

  // Caso base 1: se completo una ronda (una carta a cada jugador) ->
  // reducir el objetivo por jugador y reiniciar el indice.
  if (index === players.length) {
    return dealCardsRecursively(players, deck, cardsPerPlayer - 1, hands, 0);
  }

  const player = players[index];
  const [card, ...restDeck] = deck; // sin mutar: restDeck es un array nuevo
  const playerHand = [...(hands[player] || [])]; // copia defensiva (inmutabilidad)
  playerHand.push(card);

  // Paso recursivo: avanzar al siguiente jugador con la mano actualizada.
  return dealCardsRecursively(
    players,
    restDeck,
    cardsPerPlayer,
    { ...hands, [player]: playerHand },
    index + 1
  );
};

// Reconoce "juego no encontrado" (mismo idioma que game-session.service.js).
const findGameOrFail = async (gameId) => {
  const game = await findGameById(gameId);
  return game ? ok(game) : fail(404, ["Juego no encontrado."]);
};

/**
 * Orquesta el reparto completo de un juego.
 * Pipeline monadica (Either.pipe): cada paso recibe el valor del anterior y
 * devuelve un Either; el primer Left (error) CORTOCIRCUITA el resto.
 *
 * @param {number|string} gameId - id del juego.
 * @param {Object} [options]
 * @param {number} [options.cardsPerPlayer=7] - cartas por jugador.
 * @param {Array}  [options.deck]             - mazo a usar (inyectable: DIP).
 */
export const dealCardsForGame = async (
  gameId,
  { cardsPerPlayer = 7, deck = shuffleDeck(buildStandardDeck()) } = {}
) => {
  // H30: mutex por partida (serializa el reparto con las jugadas).
  const result = await withGameLock(gameId, () =>
    Either.pipe(
      ok(gameId),
      findGameOrFail, // paso 1: 404 si el juego no existe
      async (game) => // paso 2: 409 si el juego no esta activo
        game.status === "active"
          ? ok(game)
          : fail(409, ["El juego no esta en estado active para repartir cartas."]),
      async () => {
        // paso 2.5 (H32): un segundo reparto reiniciaria una partida en curso
        // (manos, turno e historial). Solo se reparte UNA vez por partida.
        if (getState(gameId)) {
          return fail(409, ["La partida ya fue repartida."]);
        }
        return ok(gameId);
      },
    async () => {
      // paso 3: obtener jugadores y validar la FORMA del reparto.
      const participations = await findPlayersByGame(gameId);
      const players = participations.map((p) => p.userId);
      // fromValidation: validador { isValid, errors } -> Either. Con .map
      // (Functor) transformamos Right(null) en Right(players) para el paso 4.
      return Either.fromValidation(validateDealRequest({ players, cardsPerPlayer }), 400).map(
        () => players
      );
    },
    async (players) =>
      // paso 4: 400 si el mazo no alcanza (necesita players.length * cardsPerPlayer).
      players.length * cardsPerPlayer <= deck.length
        ? ok(players)
        : fail(400, ["El mazo no tiene cartas suficientes para repartir."]),
    async (players) => {
      // paso 5: repartir (recursion) y persistir el estado inicial de la partida.
      const { hands, remainingDeck } = dealCardsRecursively(players, deck, cardsPerPlayer);
      // La pila de descarte inicia con la carta superior del mazo restante.
      const [topCard, ...restDeck] = remainingDeck;

      saveState(gameId, {
        deck: restDeck, // mazo restante para robar (Req. 3)
        hands, // mano de cada jugador (Req. 9)
        playersOrder: players, // orden de turno (Req. 6)
        discardPile: topCard ? [topCard] : [], // pila de descarte (Req. 2)
        turnHistory: [], // historial de movimientos (Req. 10)
        unoCalled: {}, // quien dijo UNO (Req. 4/5)
        currentIndex: 0, // indice del jugador en turno (Req. 6)
        direction: 1, // sentido del turno: 1 horario, -1 antihorario (Req. 6)
        activeColor: null, // color activo tras un comodin (se fija al jugarlo)
      });

      return ok({
        message: "Cards dealt successfully",
        players_dealt: players.length,
        cards_per_player: cardsPerPlayer,
      });
    }
    )
  );

  return toContract(result);
};
