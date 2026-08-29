import { jest } from "@jest/globals";

// MOCKEO ESM: game.socket solo traduce eventos WS -> services (DIP, igual que
// un controller HTTP). Los services se mockean; se verifica la delegacion y el
// broadcast a la sala con Promise.allSettled (concurrencia, Req. 12).
jest.unstable_mockModule("../../../src/services/deck.service.js", () => ({
  dealCardsForGame: jest.fn(),
}));
jest.unstable_mockModule("../../../src/services/turn.service.js", () => ({
  playCard: jest.fn(),
  drawCard: jest.fn(),
}));
jest.unstable_mockModule("../../../src/services/uno-call.service.js", () => ({
  sayUno: jest.fn(),
  challengeUno: jest.fn(),
}));
jest.unstable_mockModule("../../../src/services/game-session.service.js", () => ({
  leaveGame: jest.fn(),
}));
// Ajuste frontend: withTurnInfo lee el estado en memoria (getState) y resuelve
// el username del jugador en turno (findUserById). Se mockean para aislar.
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/user.repository.js", () => ({
  findUserById: jest.fn(),
}));
// H16: el join verifica que el usuario participa en la partida.
jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  findGameById: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/game-player.repository.js", () => ({
  findParticipation: jest.fn(),
}));
jest.unstable_mockModule("../../../src/config/logger.js", () => ({
  logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn() },
}));

const { dealCardsForGame } = await import("../../../src/services/deck.service.js");
const { playCard, drawCard } = await import("../../../src/services/turn.service.js");
const { sayUno, challengeUno } = await import("../../../src/services/uno-call.service.js");
const { leaveGame } = await import("../../../src/services/game-session.service.js");
const { getState } = await import("../../../src/repositories/game-state.repository.js");
const { findUserById } = await import("../../../src/repositories/user.repository.js");
const { findGameById } = await import("../../../src/repositories/game.repository.js");
const { findParticipation } = await import("../../../src/repositories/game-player.repository.js");
const { logger } = await import("../../../src/config/logger.js");
const { registerGameSocketHandlers } = await import("../../../src/sockets/game.socket.js");

// Crea un io falso: captura el handler de "connection" y simula las salas
// (game:X publicas y user:X privadas, H10) con entrega real por membresia.
const buildHarness = () => {
  const clients = new Map();
  const rooms = new Map(); // room -> Set<socket>
  const io = {
    on: jest.fn(),
    in: jest.fn((room) => ({ fetchSockets: async () => [...clients.values()] })),
    fetchSockets: jest.fn(async () => [...clients.values()]),
    // H10: emitir a una sala entrega SOLO a los sockets que se unieron a ella.
    to: jest.fn((room) => ({
      emit: jest.fn((event, payload) => {
        for (const member of rooms.get(room) ?? []) member.emit(event, payload);
        return io;
      }),
    })),
  };
  let connectionHandler;
  io.on.mockImplementation((event, fn) => {
    if (event === "connection") connectionHandler = fn;
  });

  const makeSocket = (id, user) => {
    const socket = {
      id,
      data: { user },
      join: jest.fn((room) => {
        if (!rooms.has(room)) rooms.set(room, new Set());
        rooms.get(room).add(socket);
      }),
      emit: jest.fn(),
      on: jest.fn(),
      handlers: {},
    };
    socket.on.mockImplementation((event, fn) => {
      socket.handlers[event] = fn;
    });
    clients.set(id, socket);
    return socket;
  };

  registerGameSocketHandlers(io);
  return { io, connectionHandler, makeSocket, clients };
};

// Estado en memoria tipico tras una accion: alice (1) jugo/robo, bob (2) es el
// siguiente en turno (currentIndex 1). findUserById traduce ids a usernames.
const setupEnrichedState = ({ deckLength = 3, aliceCards = 2, bobCards = 1, currentIndex = 1, direction = 1 } = {}) => {
  getState.mockReturnValue({
    playersOrder: [1, 2],
    currentIndex,
    direction,
    deck: Array.from({ length: deckLength }, (_, i) => ({ color: "red", value: String(i) })),
    hands: { 1: Array.from({ length: aliceCards }, (_, i) => ({ color: "yellow", value: String(i) })), 2: Array.from({ length: bobCards }, (_, i) => ({ color: "blue", value: String(i) })) },
    discardPile: [{ color: "red", value: "3" }],
  });
  findUserById.mockImplementation(async (id) => ({ id, username: id === 1 ? "alice" : "bob" }));
};

describe("game.socket (Req. 12 - eventos y broadcast)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Defaults de H16: el juego existe y el usuario 1 participa en el 2.
    findGameById.mockResolvedValue({ id: 2, status: "active" });
    findParticipation.mockResolvedValue({ userId: 1, gameId: 2 });
  });

  test("join: une al socket a la sala del juego y emite 'joined'", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);

    // Act
    await alice.handlers.join(2);

    // Assert
    expect(alice.join).toHaveBeenCalledWith("game:2");
    expect(alice.emit).toHaveBeenCalledWith("joined", { game_id: 2, user: "alice" });
  });

  test("join: rechaza a un usuario que no participa en la partida (H16)", async () => {
    // Arrange: mallory (userId 99) intenta espiar la sala del juego 2.
    const { connectionHandler, makeSocket } = buildHarness();
    const mallory = makeSocket("s9", { userId: 99, username: "mallory" });
    connectionHandler(mallory);
    findParticipation.mockResolvedValue(null);

    // Act
    await mallory.handlers.join(2);

    // Assert: no se une a la sala del JUEGO y recibe un error 403.
    // (El join de la sala privada user:99 ocurre en la conexion, H10.)
    expect(mallory.join).not.toHaveBeenCalledWith("game:2");
    expect(mallory.emit).toHaveBeenCalledWith("error", {
      statusCode: 403,
      errors: ["No participas en esta partida."],
    });
    // Observabilidad: el rechazo queda en el log con su motivo.
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "join", gameId: 2, statusCode: 403 })
    );
  });

  test("join: retorna 404 cuando el juego no existe (H16)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    findGameById.mockResolvedValue(null);

    // Act
    await alice.handlers.join(99);

    // Assert: no se une a la sala del juego (el join de user:1 es de H10).
    expect(alice.join).not.toHaveBeenCalledWith("game:99");
    expect(alice.emit).toHaveBeenCalledWith("error", {
      statusCode: 404,
      errors: ["Juego no encontrado."],
    });
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "join", gameId: 99, statusCode: 404 })
    );
  });

  test("play-card: delega en playCard y emite 'card-played' enriquecido a la sala", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    playCard.mockResolvedValue({ success: true, data: { message: "Card played successfully" } });
    setupEnrichedState();

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "5" } });

    // Assert: llama al service con (gameId, userId del token, carta, chosenColor)
    expect(playCard).toHaveBeenCalledWith(2, 1, { color: "red", value: "5" }, undefined);
    // Ajuste frontend: el payload publica turno/direccion/mazo/conteo del actor.
    const esperado = {
      user_id: 1,
      user: "alice",
      card: { color: "red", value: "5" },
      message: "Card played successfully",
      current_player: "bob",
      direction: 1,
      deck_remaining: 3,
      cards: 2,
    };
    expect(alice.emit).toHaveBeenCalledWith("card-played", expect.objectContaining(esperado));
    expect(bob.emit).toHaveBeenCalledWith("card-played", expect.objectContaining(esperado));
  });

  test("play-card: pasa chosenColor al service cuando se juega un comodin", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    playCard.mockResolvedValue({ success: true, data: { message: "Card played successfully" } });
    setupEnrichedState();

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "wild", value: "wild" }, chosenColor: "red" });

    // Assert
    expect(playCard).toHaveBeenCalledWith(2, 1, { color: "wild", value: "wild" }, "red");
  });

  test("play-card con penalidad: publica el conteo y entrega la mano en privado", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    playCard.mockResolvedValue({
      success: true,
      data: { message: "Card played successfully", penalty: { user_id: 2, card_count: 2 } },
    });
    // Bob robo 2: su mano pasa a 3 cartas.
    setupEnrichedState({ bobCards: 3 });

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "draw2" } });

    // Assert: el broadcast NO expone las cartas, solo user_id + card_count
    const broadcast = alice.emit.mock.calls.find(([event]) => event === "card-played")?.[1] ?? {};
    expect(broadcast.penalty).toEqual({ user_id: 2, card_count: 2 });
    expect(broadcast.penalty).not.toHaveProperty("cards");
    // El afectado (bob) recibe su mano en PRIVADO
    const handUpdated = bob.emit.mock.calls.find(([event]) => event === "hand-updated")?.[1] ?? {};
    expect(handUpdated).toEqual({ game_id: 2, hand: expect.any(Array) });
    expect(handUpdated.hand).toHaveLength(3);
  });

  test("challenge-uno: entrega la mano del desafiado en privado", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    challengeUno.mockResolvedValue({ success: true, data: { message: "Challenge successful", challenged: 2, penalty_cards: 2 } });
    setupEnrichedState({ currentIndex: 0, bobCards: 3, deckLength: 2, direction: -1 });

    // Act
    await alice.handlers["challenge-uno"]({ gameId: 2, challengedUserId: 2 });

    // Assert: el desafiado (bob) recibe su mano actualizada en privado
    const handUpdated = bob.emit.mock.calls.find(([event]) => event === "hand-updated")?.[1] ?? {};
    expect(handUpdated).toEqual({ game_id: 2, hand: expect.any(Array) });
    expect(handUpdated.hand).toHaveLength(3);
  });

  test("play-card: emite 'error' al socket emisor cuando el service falla", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    playCard.mockResolvedValue({ success: false, statusCode: 400, errors: ["No es tu turno."] });

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "5" } });

    // Assert
    expect(alice.emit).toHaveBeenCalledWith("error", { statusCode: 400, errors: ["No es tu turno."] });
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "play-card", gameId: 2, statusCode: 400 })
    );
  });

  test("play-card con ACK: confirma el exito por callback (H37)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    playCard.mockResolvedValue({ success: true, data: { message: "Card played successfully" } });
    setupEnrichedState();
    const ack = jest.fn();

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "5" } }, ack);

    // Assert: el cliente sabe que la jugada fue aceptada (sin duplicar error).
    expect(ack).toHaveBeenCalledWith({ success: true });
    expect(alice.emit).not.toHaveBeenCalledWith("error", expect.anything());
  });

  test("play-card con ACK y fallo: el error viaja SOLO por el callback (H37)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    playCard.mockResolvedValue({ success: false, statusCode: 400, errors: ["No es tu turno."] });
    const ack = jest.fn();

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "5" } }, ack);

    // Assert: sin doble entrega — el ACK trae el detalle, no hay evento error.
    expect(ack).toHaveBeenCalledWith({ success: false, statusCode: 400, errors: ["No es tu turno."] });
    expect(alice.emit).not.toHaveBeenCalledWith("error", expect.anything());
    // El rechazo igual queda en el log (aunque el cliente lo reciba por ACK).
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "play-card", statusCode: 400 })
    );
  });

  test("draw-card: emite 'card-drawn' enriquecido a la sala", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    drawCard.mockResolvedValue({ success: true, data: { message: "Card drawn successfully", card: { color: "blue", value: "7" } } });
    setupEnrichedState();

    // Act
    await alice.handlers["draw-card"](2);

    // Assert: al robar, alice tiene 2 cartas y el turno pasa a bob
    expect(drawCard).toHaveBeenCalledWith(2, 1);
    expect(alice.emit).toHaveBeenCalledWith(
      "card-drawn",
      expect.objectContaining({ user_id: 1, user: "alice", current_player: "bob", direction: 1, deck_remaining: 3, cards: 2 })
    );
    expect(bob.emit).toHaveBeenCalledWith("card-drawn", expect.objectContaining({ current_player: "bob" }));
  });

  test("draw-card con ACK y fallo: el error viaja SOLO por el callback (H37)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    drawCard.mockResolvedValue({ success: false, statusCode: 409, errors: ["Debes jugar una carta."] });
    const ack = jest.fn();

    // Act
    await alice.handlers["draw-card"](2, ack);

    // Assert: sin doble entrega — el ACK trae el detalle, no hay evento error.
    expect(ack).toHaveBeenCalledWith({ success: false, statusCode: 409, errors: ["Debes jugar una carta."] });
    expect(alice.emit).not.toHaveBeenCalledWith("error", expect.anything());
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "draw-card", statusCode: 409 })
    );
  });

  test("uno-challenged: emite 'uno-challenged' enriquecido con el conteo del desafiado", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    challengeUno.mockResolvedValue({ success: true, data: { message: "Challenge successful", challenged: 2, penalty_cards: 2 } });
    // El desafio NO avanza el turno: alice (1) sigue en turno; bob (2) robo 2 -> 3 cartas
    setupEnrichedState({ currentIndex: 0, bobCards: 3, deckLength: 2, direction: -1 });

    // Act
    await alice.handlers["challenge-uno"]({ gameId: 2, challengedUserId: 2 });

    // Assert: cards refleja la mano del DESAFIADO (2)
    expect(challengeUno).toHaveBeenCalledWith(2, 1, 2);
    expect(alice.emit).toHaveBeenCalledWith(
      "uno-challenged",
      expect.objectContaining({ user_id: 1, user: "alice", current_player: "alice", direction: -1, deck_remaining: 2, cards: 3 })
    );
  });

  test("deal: emite 'cards-dealt' enriquecido a la sala", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    dealCardsForGame.mockResolvedValue({ success: true, data: { message: "Cards dealt successfully", players_dealt: 2, cards_per_player: 7 } });
    setupEnrichedState();

    // Act
    await alice.handlers.deal({ gameId: 2, options: { cardsPerPlayer: 7 } });

    // Assert
    expect(dealCardsForGame).toHaveBeenCalledWith(2, { cardsPerPlayer: 7 });
    expect(alice.emit).toHaveBeenCalledWith(
      "cards-dealt",
      expect.objectContaining({ user: "alice", current_player: "bob", direction: 1, deck_remaining: 3, cards: 2 })
    );
    expect(bob.emit).toHaveBeenCalledWith("cards-dealt", expect.objectContaining({ current_player: "bob" }));
  });

  test("leave: delega en leaveGame y emite 'player-left' a la sala (con game_over si termino)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    leaveGame.mockResolvedValue({
      success: true,
      data: { message: "User left the game successfully", game_over: true, winner: 2, score: 0 },
    });
    // Tras el abandono de alice, el estado queda con bob como unico jugador.
    setupEnrichedState({ currentIndex: 1, bobCards: 2 });

    // Act
    await alice.handlers.leave(2);

    // Assert: delega con el OBJETO user (firma de leaveGame, como el REST)
    expect(leaveGame).toHaveBeenCalledWith(2, { userId: 1, username: "alice" });
    expect(alice.emit).toHaveBeenCalledWith(
      "player-left",
      expect.objectContaining({
        user_id: 1,
        user: "alice",
        game_over: true,
        winner: 2,
        current_player: "bob",
        direction: 1,
        deck_remaining: 3,
        cards: 2,
      })
    );
    expect(bob.emit).toHaveBeenCalledWith("player-left", expect.objectContaining({ game_over: true, winner: 2 }));
  });

  test("leave: emite 'error' al socket emisor cuando el service falla", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    leaveGame.mockResolvedValue({ success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] });

    // Act
    await alice.handlers.leave(2);

    // Assert: solo al emisor, sin broadcast
    expect(alice.emit).toHaveBeenCalledWith("error", { statusCode: 404, errors: ["El usuario no esta en el juego."] });
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "leave", gameId: 2, statusCode: 404 })
    );
  });

  test("leave: con ACK, confirma el resultado por callback y NO emite 'error' (H33)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    leaveGame.mockResolvedValue({ success: true, data: { message: "User left the game successfully" } });
    const ack = jest.fn();

    // Act: el cliente moderno pasa el callback de confirmacion.
    await alice.handlers.leave(2, ack);

    // Assert: el ack recibe el resultado del service; el 'player-left' sigue
    // emitiendose a la sala.
    expect(ack).toHaveBeenCalledWith({ success: true });
    expect(alice.emit).toHaveBeenCalledWith(
      "player-left",
      expect.objectContaining({ user_id: 1, user: "alice" })
    );
  });

  test("leave: con ACK y fallo, el error viaja SOLO por el callback (H33)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    leaveGame.mockResolvedValue({ success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] });
    const ack = jest.fn();

    // Act
    await alice.handlers.leave(2, ack);

    // Assert: sin doble entrega — el error va por el ack, no por el evento.
    expect(ack).toHaveBeenCalledWith({
      success: false,
      statusCode: 404,
      errors: ["El usuario no esta en el juego."],
    });
    expect(alice.emit).not.toHaveBeenCalledWith("error", {
      statusCode: 404,
      errors: ["El usuario no esta en el juego."],
    });
  });

  test("withTurnInfo: sin estado repartido, el payload se emite sin enriquecer", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    playCard.mockResolvedValue({ success: true, data: { message: "Card played successfully" } });
    getState.mockReturnValue(null);

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "5" } });

    // Assert: solo el payload base, sin campos de estado publico
    const payload = alice.emit.mock.calls.find(([event]) => event === "card-played")?.[1] ?? {};
    expect(payload).not.toHaveProperty("current_player");
    expect(payload).not.toHaveProperty("direction");
    expect(payload).not.toHaveProperty("deck_remaining");
    expect(payload).not.toHaveProperty("cards");
    expect(payload).toEqual(expect.objectContaining({ user: "alice", card: { color: "red", value: "5" } }));
  });

  test("draw-card: la sala NO recibe la carta robada; el jugador la recibe en privado (H25)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    drawCard.mockResolvedValue({
      success: true,
      data: { message: "Card drawn successfully", card: { color: "green", value: "5" } },
    });
    setupEnrichedState({ aliceCards: 3 });

    // Act
    await alice.handlers["draw-card"](2);

    // Assert: el broadcast de sala NO incluye la carta (solo info publica).
    const roomPayload = bob.emit.mock.calls.find(([event]) => event === "card-drawn")?.[1] ?? {};
    expect(roomPayload).toMatchObject({
      user_id: 1,
      user: "alice",
      deck_remaining: 3,
      cards: 3,
    });
    expect(roomPayload).not.toHaveProperty("card");

    // El jugador recibe su mano completa en PRIVADO (canal hand-updated).
    const handPayload = alice.emit.mock.calls.find(([event]) => event === "hand-updated")?.[1];
    expect(handPayload).toMatchObject({ game_id: 2 });
    expect(handPayload.hand).toHaveLength(3);

    // bob NO recibe hand-updated (canal privado).
    expect(bob.emit.mock.calls.some(([event]) => event === "hand-updated")).toBe(false);
  });

  test("connection: cada socket se une a su sala privada user:<id> (H10)", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });

    // Act
    connectionHandler(alice);
    connectionHandler(bob);

    // Assert: la sala privada permite entregar datos privados (manos) sin
    // recorrer todos los sockets del servidor.
    expect(alice.join).toHaveBeenCalledWith("user:1");
    expect(bob.join).toHaveBeenCalledWith("user:2");
  });

  test("hand-updated (H10): se emite SOLO a la sala privada del usuario, sin fetchSockets", async () => {
    // Arrange
    const { connectionHandler, makeSocket, io } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    drawCard.mockResolvedValue({
      success: true,
      data: { message: "Card drawn successfully", card: { color: "green", value: "5" } },
    });
    setupEnrichedState({ aliceCards: 3 });

    // Act
    await alice.handlers["draw-card"](2);

    // Assert: la mano privada viaja por io.to("user:1") — alice la recibe,
    // bob no; y NUNCA se recorren todos los sockets del servidor.
    expect(io.to).toHaveBeenCalledWith("user:1");
    const handPayload = alice.emit.mock.calls.find(([event]) => event === "hand-updated")?.[1];
    expect(handPayload).toMatchObject({ game_id: 2 });
    expect(handPayload.hand).toHaveLength(3);
    expect(bob.emit.mock.calls.some(([event]) => event === "hand-updated")).toBe(false);
    expect(io.fetchSockets).not.toHaveBeenCalled();
  });

  test("draw-card / say-uno / challenge-uno: delegan en los services con el userId del token", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    drawCard.mockResolvedValue({ success: true, data: { card: { color: "blue", value: "7" } } });
    sayUno.mockResolvedValue({ success: true, data: { message: "UNO said successfully" } });
    challengeUno.mockResolvedValue({ success: true, data: { challenged: 2, penalty_cards: 2 } });

    // Act
    await alice.handlers["draw-card"](2);
    await alice.handlers["say-uno"](2);
    await alice.handlers["challenge-uno"]({ gameId: 2, challengedUserId: 2 });

    // Assert
    expect(drawCard).toHaveBeenCalledWith(2, 1);
    expect(sayUno).toHaveBeenCalledWith(2, 1);
    expect(challengeUno).toHaveBeenCalledWith(2, 1, 2);
  });

  test("draw-card/say-uno/challenge-uno/deal: emiten 'error' al socket emisor cuando el service falla", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    drawCard.mockResolvedValue({ success: false, statusCode: 409, errors: ["Debes jugar una carta."] });
    sayUno.mockResolvedValue({ success: false, statusCode: 400, errors: ["Solo puedes decir UNO con 1 carta."] });
    challengeUno.mockResolvedValue({ success: false, statusCode: 400, errors: ["El jugador ya dijo UNO."] });
    dealCardsForGame.mockResolvedValue({ success: false, statusCode: 409, errors: ["Juego no activo."] });

    // Act
    await alice.handlers["draw-card"](2);
    await alice.handlers["say-uno"](2);
    await alice.handlers["challenge-uno"]({ gameId: 2, challengedUserId: 2 });
    await alice.handlers.deal({ gameId: 2 });

    // Assert: cada fallo se emite como 'error' SOLO al socket emisor (no broadcast)
    expect(alice.emit).toHaveBeenCalledWith("error", { statusCode: 409, errors: ["Debes jugar una carta."] });
    expect(alice.emit).toHaveBeenCalledWith("error", { statusCode: 400, errors: ["Solo puedes decir UNO con 1 carta."] });
    expect(alice.emit).toHaveBeenCalledWith("error", { statusCode: 400, errors: ["El jugador ya dijo UNO."] });
    expect(alice.emit).toHaveBeenCalledWith("error", { statusCode: 409, errors: ["Juego no activo."] });
    // Y todos quedan registrados en el log (evento + motivo).
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "draw-card", statusCode: 409 })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "say-uno", statusCode: 400 })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "challenge-uno", statusCode: 400 })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      "socket event rejected",
      expect.objectContaining({ event: "deal", statusCode: 409 })
    );
  });
});

describe("game.socket · desconexion (H15)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    // Defaults de H16: el juego existe y el usuario 1 participa en el 2.
    findGameById.mockResolvedValue({ id: 2, status: "active" });
    findParticipation.mockResolvedValue({ userId: 1, gameId: 2 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("disconnect sin leave programa un abandono automatico tras la gracia", async () => {
    // Arrange
    const { connectionHandler, makeSocket, clients } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    await alice.handlers.join(2);
    leaveGame.mockResolvedValue({ success: true, data: { message: "User left the game successfully" } });
    setupEnrichedState();

    // Act: alice cierra la pestana sin emitir leave.
    await alice.handlers.disconnect();
    // Dentro de la gracia NO se abandona.
    await jest.advanceTimersByTimeAsync(15_000);
    expect(leaveGame).not.toHaveBeenCalled();
    // Pasada la gracia, se abandona y se avisa a la sala.
    await jest.advanceTimersByTimeAsync(15_000);
    expect(leaveGame).toHaveBeenCalledWith("2", { userId: 1, username: "alice" });
    const payload = bob.emit.mock.calls.find(([event]) => event === "player-left")?.[1];
    expect(payload).toMatchObject({ user_id: 1, user: "alice" });
  });

  test("la reconexion del mismo usuario cancela el abandono pendiente", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    await alice.handlers.join(2);

    // Act: alice se desconecta y reconecta (socket nuevo) antes de la gracia.
    await alice.handlers.disconnect();
    const alice2 = makeSocket("s3", { userId: 1, username: "alice" });
    connectionHandler(alice2);
    await jest.advanceTimersByTimeAsync(60_000);

    // Assert: el auto-leave se cancelo (no hubo abandono).
    expect(leaveGame).not.toHaveBeenCalled();
  });

  test("con otro socket del mismo usuario conectado no se programa abandono", async () => {
    // Arrange: alice en dos pestanas; una se desconecta.
    const { connectionHandler, makeSocket } = buildHarness();
    const aliceTab1 = makeSocket("s1", { userId: 1, username: "alice" });
    const aliceTab2 = makeSocket("s2", { userId: 1, username: "alice" });
    connectionHandler(aliceTab1);
    connectionHandler(aliceTab2);
    await aliceTab1.handlers.join(2);

    // Act
    await aliceTab1.handlers.disconnect();
    await jest.advanceTimersByTimeAsync(60_000);

    // Assert: la otra pestana mantiene la partida viva.
    expect(leaveGame).not.toHaveBeenCalled();
  });

  test("sin salas unidas la desconexion no programa nada", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);

    // Act
    await alice.handlers.disconnect();
    await jest.advanceTimersByTimeAsync(60_000);

    // Assert
    expect(leaveGame).not.toHaveBeenCalled();
  });
});
