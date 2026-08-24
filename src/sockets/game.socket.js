import { dealCardsForGame } from "../services/deck.service.js";
import { playCard, drawCard } from "../services/turn.service.js";
import { sayUno, challengeUno } from "../services/uno-call.service.js";
import { getState } from "../repositories/game-state.repository.js";
import { findUserById } from "../repositories/user.repository.js";

// Capa de sockets (Req. 12): traduce eventos WebSocket a llamadas a los
// services ya construidos (DIP, mismo principio que un controller HTTP).
// NO contiene logica de juego: la regla vive en los services.

/**
 * Ajuste de integracion con el frontend: enriquece un payload de broadcast con
 * el ESTADO PUBLICO resultante de la accion (turno, direccion, mazo restante y
 * el conteo de cartas del jugador afectado). Asi el frontend sincroniza
 * turno/mazo en vivo sin necesidad de polling a GET /state.
 *
 * Es de solo lectura: usa getState (repositorio en memoria) y findUserById
 * (solo para traducir el userId en turno a su username, como hace /state).
 * Si la partida no tiene estado repartido, devuelve el payload sin cambios.
 *
 * Nota: cuando la partida termina (game_over), endTurn no avanza, asi que
 * current_player sigue apuntando al ganador; el payload ya trae winner/score.
 * @param {number|string} gameId
 * @param {number} affectedUserId - jugador cuyo conteo de cartas se expone.
 * @param {Object} payload - payload original del evento.
 */
const withTurnInfo = async (gameId, affectedUserId, payload) => {
  const state = getState(gameId);
  if (!state) return payload;
  const currentId = state.playersOrder[state.currentIndex];
  const user = currentId ? await findUserById(currentId) : null;
  return {
    ...payload,
    current_player: user ? user.username : null,
    direction: state.direction,
    deck_remaining: state.deck.length,
    cards: (state.hands[affectedUserId] || []).length,
  };
};

/**
 * CONCURRENCIA (Req. 12): notifica a todos los clientes de la sala del juego.
 * Node es de un solo hilo; la concurrencia real aqui es I/O (emit a N sockets).
 * Promise.allSettled evita que un cliente lento/desconectado bloquee el resto.
 * @param {import("socket.io").Server} io
 * @param {number|string} gameId
 * @param {string} event
 * @param {*} payload
 */
const notifyRoom = async (io, gameId, event, payload) => {
  const sockets = await io.in(`game:${gameId}`).fetchSockets();
  await Promise.allSettled(sockets.map((s) => s.emit(event, payload)));
};

// Emite el evento de exito a la sala, o 'error' solo al socket emisor.
// buildPayload puede ser async (withTurnInfo resuelve un username en la BD),
// por eso se espera (await) antes de hacer el broadcast a la sala.
const respond = async (socket, io, gameId, result, event, buildPayload) => {
  if (result.success) {
    return notifyRoom(io, gameId, event, await buildPayload(result.data));
  }
  return socket.emit("error", { statusCode: result.statusCode, errors: result.errors });
};

export const registerGameSocketHandlers = (io) => {
  io.on("connection", (socket) => {
    const { userId, username } = socket.data.user;

    // Unirse a la sala del juego (para recibir broadcasts de esa partida).
    socket.on("join", (gameId) => {
      socket.join(`game:${gameId}`);
      socket.emit("joined", { game_id: gameId, user: username });
      notifyRoom(io, gameId, "player-joined", { user_id: userId, user: username });
    });

    // Repartir cartas (Req. 1) y avisar a todos en la sala.
    socket.on("deal", async ({ gameId, options } = {}) => {
      const result = await dealCardsForGame(gameId, options || {});
      await respond(socket, io, gameId, result, "cards-dealt", async (data) =>
        withTurnInfo(gameId, userId, { ...data, user: username })
      );
    });

    // Jugar una carta (Req. 2/6/7).
    socket.on("play-card", async ({ gameId, card } = {}) => {
      const result = await playCard(gameId, userId, card);
      await respond(socket, io, gameId, result, "card-played", async (data) =>
        withTurnInfo(gameId, userId, {
          user_id: userId,
          user: username,
          card,
          ...data,
        })
      );
    });

    // Robar una carta (Req. 3).
    socket.on("draw-card", async (gameId) => {
      const result = await drawCard(gameId, userId);
      await respond(socket, io, gameId, result, "card-drawn", async (data) =>
        withTurnInfo(gameId, userId, { user_id: userId, user: username, ...data })
      );
    });

    // Decir UNO (Req. 4). El turno/mazo no cambian: se mantiene el payload simple.
    socket.on("say-uno", async (gameId) => {
      const result = await sayUno(gameId, userId);
      await respond(socket, io, gameId, result, "uno-said", (data) => ({
        user_id: userId,
        user: username,
        ...data,
      }));
    });

    // Desafiar UNO (Req. 5).
    socket.on("challenge-uno", async ({ gameId, challengedUserId } = {}) => {
      const result = await challengeUno(gameId, userId, challengedUserId);
      // El jugador afectado es el DESAFIADO (roba 2): cards = su nuevo conteo.
      await respond(socket, io, gameId, result, "uno-challenged", async (data) =>
        withTurnInfo(gameId, challengedUserId, { user_id: userId, user: username, ...data })
      );
    });

    // Desconexion limpia: socket.io abandona las salas automaticamente.
    socket.on("disconnect", () => {});
  });
};
