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
};
