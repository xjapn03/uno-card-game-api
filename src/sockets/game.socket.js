import { dealCardsForGame } from "../services/deck.service.js";
import { playCard, drawCard } from "../services/turn.service.js";
import { sayUno, challengeUno } from "../services/uno-call.service.js";

// Capa de sockets (Req. 12): traduce eventos WebSocket a llamadas a los
// services ya construidos (DIP, mismo principio que un controller HTTP).
// NO contiene logica de juego: la regla vive en los services.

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
const respond = (socket, io, gameId, result, event, buildPayload) => {
  if (result.success) {
    return notifyRoom(io, gameId, event, buildPayload(result.data));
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
      respond(socket, io, gameId, result, "cards-dealt", (data) => ({ ...data, user: username }));
    });

    // Jugar una carta (Req. 2/6/7).
    socket.on("play-card", async ({ gameId, card } = {}) => {
      const result = await playCard(gameId, userId, card);
      respond(socket, io, gameId, result, "card-played", (data) => ({
        user_id: userId,
        user: username,
        card,
        ...data,
      }));
    });

    // Robar una carta (Req. 3).
    socket.on("draw-card", async (gameId) => {
      const result = await drawCard(gameId, userId);
      respond(socket, io, gameId, result, "card-drawn", (data) => ({ user_id: userId, user: username, ...data }));
    });

    // Decir UNO (Req. 4).
    socket.on("say-uno", async (gameId) => {
      const result = await sayUno(gameId, userId);
      respond(socket, io, gameId, result, "uno-said", (data) => ({ user_id: userId, user: username, ...data }));
    });

    // Desafiar UNO (Req. 5).
    socket.on("challenge-uno", async ({ gameId, challengedUserId } = {}) => {
      const result = await challengeUno(gameId, userId, challengedUserId);
      respond(socket, io, gameId, result, "uno-challenged", (data) => ({ user_id: userId, user: username, ...data }));
    });

    // Desconexion limpia: socket.io abandona las salas automaticamente.
    socket.on("disconnect", () => {});
  });
};
