import { dealCardsForGame } from "../services/deck.service.js";
import { playCard, drawCard } from "../services/turn.service.js";
import { sayUno, challengeUno } from "../services/uno-call.service.js";
import { leaveGame } from "../services/game-session.service.js";
import { getState } from "../repositories/game-state.repository.js";
import { findUserById } from "../repositories/user.repository.js";
import { findGameById } from "../repositories/game.repository.js";
import { findParticipation } from "../repositories/game-player.repository.js";
import { logger } from "../config/logger.js";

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
    active_color: state.activeColor ?? null,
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

/**
 * Emite un evento PRIVADO a todos los sockets de un usuario (p. ej. su mano
 * actualizada tras una penalidad). Los datos privados NO van al broadcast.
 *
 * H10: cada socket se une a una sala privada `user:${userId}` al conectar;
 * emitir a esa sala es O(1) para Socket.IO (no recorre todos los sockets del
 * servidor, antes era io.fetchSockets() + filtro por usuario). Socket.IO
 * limpia la sala automaticamente cuando el socket se desconecta.
 */
const notifyUser = (io, userId, event, payload) => {
  io.to(`user:${userId}`).emit(event, payload);
};

// Emite el evento de exito a la sala, o 'error' solo al socket emisor.
// buildPayload puede ser async (withTurnInfo resuelve un username en la BD),
// por eso se espera (await) antes de hacer el broadcast a la sala.
// `logEvent` es el nombre del evento ENTRANTE del cliente (p. ej. "say-uno"):
// el broadcast se llama distinto ("uno-said") pero en el log interesa saber
// que accion del jugador fue rechazada.
const respond = async (socket, io, gameId, result, event, buildPayload, logEvent = event) => {
  if (result.success) {
    return notifyRoom(io, gameId, event, await buildPayload(result.data));
  }
  logRejectedEvent(socket, logEvent, gameId, result);
  return socket.emit("error", { statusCode: result.statusCode, errors: result.errors });
};

// Observabilidad: los rechazos de eventos de mesa (fuera de turno, carta
// invalida, etc.) NO pasan por morgan (son socket, no HTTP) y antes solo
// viajaban al cliente afectado — nadie mas los veia. Quedan registrados como
// warn con el evento, la partida, el usuario y el motivo para diagnosticar la
// mesa sin depender del reporte manual del jugador.
const logRejectedEvent = (socket, event, gameId, result) => {
  logger.warn("socket event rejected", {
    event,
    gameId: gameId ?? null,
    userId: socket.data.user?.userId ?? null,
    statusCode: result.statusCode,
    errors: result.errors,
  });
};

// ============================================================================
// Desconexion con gracia (H15)
// ----------------------------------------------------------------------------
// Si un cliente se desconecta sin emitir "leave" (cierra la pestana, pierde
// la red), se programa un abandono automatico tras GRACE_MS. Si el mismo
// usuario reconecta antes de que expire el plazo, el abandono se cancela
// (socket.io conecta con un socket NUEVO y un handshake nuevo). Si el usuario
// conserva OTRO socket conectado (multi-pestana), no se programa nada.
// ============================================================================
const GRACE_MS = 30_000;

// userId -> Map(gameId -> timeout) de abandonos pendientes por desconexion.
const pendingLeaves = new Map();

// Cancela el auto-leave pendiente de un usuario para una partida.
const cancelPendingLeave = (userId, gameId) => {
  const byUser = pendingLeaves.get(userId);
  if (!byUser) return;
  const timer = byUser.get(String(gameId));
  if (timer) {
    clearTimeout(timer);
    byUser.delete(String(gameId));
    if (byUser.size === 0) pendingLeaves.delete(userId);
  }
};

// Programa el abandono de una partida tras el grace period. Usa el MISMO
// service que el leave manual (game-session.service) y el mismo broadcast.
const scheduleAutoLeave = (socket, io, gameId) => {
  const gameKey = String(gameId);
  const user = socket.data.user;
  const userId = user.userId;

  const timer = setTimeout(async () => {
    pendingLeaves.get(userId)?.delete(gameKey);
    if (pendingLeaves.get(userId)?.size === 0) pendingLeaves.delete(userId);

    const result = await leaveGame(gameId, user);
    if (result.success) {
      const payload = await withTurnInfo(gameId, userId, {
        user_id: userId,
        user: user.username,
        ...result.data,
      });
      await notifyRoom(io, gameId, "player-left", payload);
    }
  }, GRACE_MS);
  // No mantener vivo el proceso solo por un auto-leave pendiente.
  if (typeof timer.unref === "function") timer.unref();

  if (!pendingLeaves.has(userId)) pendingLeaves.set(userId, new Map());
  pendingLeaves.get(userId).set(gameKey, timer);
};

export const registerGameSocketHandlers = (io) => {
  io.on("connection", (socket) => {
    const { userId, username } = socket.data.user;

    // H10: sala privada por usuario. Los datos privados (manos) se emiten
    // directo a user:${userId} sin recorrer todos los sockets del servidor;
    // socket.io limpia la sala automaticamente al desconectar.
    socket.join(`user:${userId}`);

    // H15: el usuario reconecto (socket NUEVO + handshake) -> se cancelan los
    // abandonos pendientes programados por su desconexion anterior.
    const pending = pendingLeaves.get(userId);
    if (pending) {
      for (const timer of pending.values()) clearTimeout(timer);
      pendingLeaves.delete(userId);
    }

    // Unirse a la sala del juego (para recibir broadcasts de esa partida).
    // H16: SOLO los participantes de la partida pueden suscribirse a su sala;
    // un usuario autenticado pero ajeno no debe espiar los broadcasts.
    // Se registran las salas para poder auto-abandonarlas en "disconnect" (H15).
    socket.on("join", async (gameId) => {
      const game = await findGameById(gameId);
      if (!game) {
        logRejectedEvent(socket, "join", gameId, {
          statusCode: 404,
          errors: ["Juego no encontrado."],
        });
        return socket.emit("error", { statusCode: 404, errors: ["Juego no encontrado."] });
      }
      const participation = await findParticipation(userId, gameId);
      if (!participation) {
        logRejectedEvent(socket, "join", gameId, {
          statusCode: 403,
          errors: ["No participas en esta partida."],
        });
        return socket.emit("error", {
          statusCode: 403,
          errors: ["No participas en esta partida."],
        });
      }

      socket.data.joinedGames ??= new Set();
      socket.data.joinedGames.add(String(gameId));
      socket.join(`game:${gameId}`);
      socket.emit("joined", { game_id: gameId, user: username });
      notifyRoom(io, gameId, "player-joined", { user_id: userId, user: username });
    });

    // Repartir cartas (Req. 1) y avisar a todos en la sala.
    socket.on("deal", async ({ gameId, options } = {}) => {
      const result = await dealCardsForGame(gameId, options || {});
      await respond(socket, io, gameId, result, "cards-dealt", async (data) =>
        withTurnInfo(gameId, userId, { ...data, user: username })
      , "deal");
    });

    // Jugar una carta (Req. 2/6/7). `chosenColor` llega al jugar un comodin.
    // H37: el cliente puede pasar un callback ACK (como en leave) para saber
    // si la jugada fue ACEPTADA; con ACK el error NO se duplica por evento.
    socket.on("play-card", async ({ gameId, card, chosenColor } = {}, ack) => {
      const result = await playCard(gameId, userId, card, chosenColor);
      if (result.success) {
        if (typeof ack === "function") ack({ success: true });
        const payload = await withTurnInfo(gameId, userId, {
          user_id: userId,
          user: username,
          card,
          ...result.data,
        });
        // Penalidad (draw2/wild4): el broadcast publica solo el conteo del
        // afectado; sus CARTAS se entregan en privado via hand-updated.
        if (result.data.penalty) {
          const penaltyUser = result.data.penalty.user_id;
          payload.penalty = { user_id: penaltyUser, card_count: result.data.penalty.card_count };
          const state = getState(gameId);
          notifyUser(io, penaltyUser, "hand-updated", {
            game_id: gameId,
            hand: state?.hands[penaltyUser] ?? [],
          });
        }
        return notifyRoom(io, gameId, "card-played", payload);
      }
      logRejectedEvent(socket, "play-card", gameId, result);
      // H37: con ACK el error viaja por el callback (evita doble notificacion);
      // sin ACK (clientes viejos / tests) sigue el evento "error".
      if (typeof ack === "function") {
        return ack({ success: false, statusCode: result.statusCode, errors: result.errors });
      }
      return socket.emit("error", { statusCode: result.statusCode, errors: result.errors });
    });

    // Robar una carta (Req. 3). H37: soporta ACK opcional (mismo contrato).
    socket.on("draw-card", async (gameId, ack) => {
      const result = await drawCard(gameId, userId);
      if (result.success) {
        if (typeof ack === "function") ack({ success: true });
        // H25: la carta robada NO viaja en el broadcast de sala (un rival no
        // debe conocerla). La sala recibe solo informacion publica (turno,
        // mazo, conteo); el jugador recibe su mano completa en PRIVADO via
        // hand-updated (mismo canal que las penalidades).
        const publicPayload = await withTurnInfo(gameId, userId, {
          user_id: userId,
          user: username,
          message: result.data.message,
        });
        await notifyRoom(io, gameId, "card-drawn", publicPayload);

        const state = getState(gameId);
        notifyUser(io, userId, "hand-updated", {
          game_id: gameId,
          hand: state?.hands[userId] ?? [],
        });
        return;
      }
      logRejectedEvent(socket, "draw-card", gameId, result);
      if (typeof ack === "function") {
        return ack({ success: false, statusCode: result.statusCode, errors: result.errors });
      }
      return socket.emit("error", { statusCode: result.statusCode, errors: result.errors });
    });

    // Decir UNO (Req. 4). El turno/mazo no cambian: se mantiene el payload simple.
    socket.on("say-uno", async (gameId) => {
      const result = await sayUno(gameId, userId);
      await respond(socket, io, gameId, result, "uno-said", (data) => ({
        user_id: userId,
        user: username,
        ...data,
      }), "say-uno");
    });

    // Desafiar UNO (Req. 5).
    socket.on("challenge-uno", async ({ gameId, challengedUserId } = {}) => {
      const result = await challengeUno(gameId, userId, challengedUserId);
      if (result.success) {
        // El jugador afectado es el DESAFIADO (roba 2): cards = su nuevo conteo.
        const payload = await withTurnInfo(gameId, challengedUserId, {
          user_id: userId,
          user: username,
          ...result.data,
        });
        // Las cartas de penalidad del desafiado se entregan en privado.
        const state = getState(gameId);
        notifyUser(io, challengedUserId, "hand-updated", {
          game_id: gameId,
          hand: state?.hands[challengedUserId] ?? [],
        });
        return notifyRoom(io, gameId, "uno-challenged", payload);
      }
      logRejectedEvent(socket, "challenge-uno", gameId, result);
      return socket.emit("error", { statusCode: result.statusCode, errors: result.errors });
    });

    // Abandonar la partida: se informa a la sala (player-left) y, si quedaron
    // menos de 2 jugadores, el ultimo que quedo gana y la partida termina
    // (el payload trae game_over/winner para que el frontend muestre el fin).
    // leaveGame espera el OBJETO user (igual que el controller HTTP), no el id.
    // H33: el handler acepta un callback de ACK para que el cliente navegue
    // SOLO despues de que el servidor proceso el abandono.
    socket.on("leave", async (gameId, ack) => {
      // Abandono explicito: se cancela cualquier auto-leave pendiente.
      cancelPendingLeave(userId, gameId);
      const result = await leaveGame(gameId, socket.data.user);

      if (!result.success) {
        logRejectedEvent(socket, "leave", gameId, result);
      }
      if (typeof ack === "function") {
        ack({ success: result.success, statusCode: result.statusCode, errors: result.errors });
      }

      if (result.success) {
        const payload = await withTurnInfo(gameId, userId, {
          user_id: userId,
          user: username,
          ...result.data,
        });
        return notifyRoom(io, gameId, "player-left", payload);
      }
      // Sin ack (clientes viejos / tests): el error viaja como evento.
      if (typeof ack !== "function") {
        return socket.emit("error", { statusCode: result.statusCode, errors: result.errors });
      }
      return undefined;
    });

    // Desconexion (H15): cierre de pestana o perdida de red sin "leave".
    // Se programa un abandono automatico con gracia para permitir la
    // reconexion; si el usuario conserva otro socket (multi-pestana), la
    // partida sigue viva y no se programa nada.
    socket.on("disconnect", async () => {
      const joinedGames = socket.data.joinedGames ?? new Set();
      if (joinedGames.size === 0) return;

      const sockets = await io.fetchSockets();
      const stillConnected = sockets.some(
        (s) => s.id !== socket.id && s.data.user?.userId === userId
      );
      if (stillConnected) return;

      for (const gameId of joinedGames) {
        scheduleAutoLeave(socket, io, gameId);
      }
    });
  });
};
