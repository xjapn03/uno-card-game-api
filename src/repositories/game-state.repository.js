// Repositorio del ESTADO MUTABLE de la partida en curso (Req. 1-12).
//
// DECISION DE DISENO (documentada en el README):
//   El estado de la partida en curso (mano, mazo, pila de descarte, historial,
//   turno) vive en MEMORIA (un Map por gameId) y NO en PostgreSQL.
//   Solo se persisten los RESULTADOS FINALES (scores / historico de partidas)
//   en los repositorios ya existentes (game, score, card).
//
//   Por que memoria en vez de JSONB:
//     1. Es un capstone: la partida no necesita sobrevivir a un reinicio.
//     2. Evita migraciones con columnas JSONB y su sincronizacion.
//     3. Los accesos a este estado son de altisima frecuencia (cada jugada),
//        y en memoria son O(1) y sin round-trip a la BD.
//
// Es la unica excepcion a "repository = persistencia": aqui la persistencia
// es el Map, y el repositorio sigue siendo la unica capa que conoce el estado.

const states = new Map();

// Jugadores que abandonaron una partida (gameId -> Set de userId). Impide que
// vuelvan a unirse (Req: "sin posibilidad de volver a unirse"). Viven en
// memoria junto al estado: no son datos historicos que deban persistirse.
const leavers = new Map();

// ============================================================================
// Mutex por partida (H30)
// ----------------------------------------------------------------------------
// Serializa las operaciones que mutan el estado en memoria de UNA misma
// partida (playCard, drawCard, sayUno, challengeUno, leave, deal). Node es de
// un solo hilo, pero las operaciones son async (round-trips a la BD en el fin
// de partida): sin serializacion, dos eventos concurrentes podrian validar
// contra el MISMO estado viejo y finalizar la partida DOS veces (doble score
// en el leaderboard). La cola garantiza que cada operacion vea el estado ya
// persistido por la anterior.
// ============================================================================
const operationLocks = new Map();

/**
 * Ejecuta `operation` en exclusividad para un gameId: las operaciones
 * encoladas se ejecutan en orden FIFO. Devuelve el resultado real de la
 * operacion (rechaza si la operacion rechaza); la cola nunca se rompe.
 * @param {number|string} gameId
 * @param {() => Promise<*>} operation
 * @returns {Promise<*>}
 */
export const withGameLock = async (gameId, operation) => {
  const key = String(gameId);
  const previous = operationLocks.get(key) ?? Promise.resolve();
  // Se encadena a la operacion anterior (aunque esta haya fallado).
  const current = previous.then(operation, operation);
  // La cola guarda una promesa que NUNCA rechaza (no rompe la cadena).
  const tail = current.catch(() => {});
  operationLocks.set(key, tail);
  tail.finally(() => {
    // Solo se libera si no llego una operacion mas nueva mientras tanto.
    if (operationLocks.get(key) === tail) operationLocks.delete(key);
  });
  return current;
};

/** Guarda (o sobrescribe) el estado de un juego. */
export const saveState = (gameId, state) => {
  // Normaliza la clave a string: HTTP pasa "2" y socket.io puede pasar el
  // numero 2; sin normalizar serian claves distintas en el Map (bug Req. 12).
  states.set(String(gameId), state);
  return state;
};

/** Devuelve el estado de un juego, o null si aun no existe. */
export const getState = (gameId) => states.get(String(gameId)) || null;

/**
 * Remueve a un jugador del estado en memoria de la partida (mano, orden de
 * turno y declaracion de UNO) y reajusta currentIndex.
 *
 * PURA: devuelve un estado NUEVO con spread; no muta el original.
 * - Si el que se va estaba antes que el turno actual, el indice baja en 1.
 * - Si el que se va estaba en turno, el indice se mantiene (apunta al
 *   siguiente jugador que queda).
 * - Si no quedan jugadores (o el indice quedo fuera de rango), vuelve a 0.
 *
 * @param {Object} state
 * @param {number} userId - jugador que abandona.
 * @returns {Object} estado sin ese jugador.
 */
export const removePlayerFromState = (state, userId) => {
  const index = state.playersOrder.indexOf(userId);
  if (index === -1) return state;

  const playersOrder = state.playersOrder.filter((id) => id !== userId);
  const { [userId]: _removedHand, ...hands } = state.hands;
  const { [userId]: _removedUno, ...unoCalled } = state.unoCalled;

  let currentIndex = state.currentIndex;
  if (index < currentIndex) currentIndex -= 1;
  if (playersOrder.length === 0 || currentIndex >= playersOrder.length) currentIndex = 0;

  return { ...state, playersOrder, hands, unoCalled, currentIndex };
};

/** Registra que un usuario abandono una partida (no podra volver a unirse). */
export const recordLeaver = (gameId, userId) => {
  const key = String(gameId);
  const set = leavers.get(key) || new Set();
  set.add(Number(userId));
  leavers.set(key, set);
};

/** Devuelve true si el usuario abandono previamente esta partida. */
export const hasLeft = (gameId, userId) =>
  Boolean(leavers.get(String(gameId))?.has(Number(userId)));

/**
 * Req. 10: agrega una entrada al historial de movimientos.
 * PUSH INMUTABLE: crea un array NUEVO ([...history, entry]); no muta el
 * original (mismo estilo inmutable del resto del proyecto). Los services la
 * usan al componer el estado tras cada accion (jugar, robar, desafiar).
 * @param {Array} history - historial actual del estado.
 * @param {Object} entry - entrada { type, userId, card, at }.
 * @returns {Array} historial nuevo con la entrada al final.
 */
export const appendToHistory = (history, entry) => [...history, entry];

/** Vacia el estado global. Util para aislamiento entre tests. */
export const resetState = () => {
  states.clear();
  leavers.clear();
  operationLocks.clear();
};
