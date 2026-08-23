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

const { dealCardsForGame } = await import("../../../src/services/deck.service.js");
const { playCard, drawCard } = await import("../../../src/services/turn.service.js");
const { sayUno, challengeUno } = await import("../../../src/services/uno-call.service.js");
const { registerGameSocketHandlers } = await import("../../../src/sockets/game.socket.js");

// Crea un io falso: captura el handler de "connection" y simula las salas
// devolviendo todos los clientes conectados (fetchSockets).
const buildHarness = () => {
  const clients = new Map();
  const io = {
    on: jest.fn(),
    in: jest.fn((room) => ({ fetchSockets: async () => [...clients.values()] })),
  };
  let connectionHandler;
  io.on.mockImplementation((event, fn) => {
    if (event === "connection") connectionHandler = fn;
  });

  const makeSocket = (id, user) => {
    const socket = {
      id,
      data: { user },
      join: jest.fn(),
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

describe("game.socket (Req. 12 - eventos y broadcast)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("join: une al socket a la sala del juego y emite 'joined'", () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);

    // Act
    alice.handlers.join(2);

    // Assert
    expect(alice.join).toHaveBeenCalledWith("game:2");
    expect(alice.emit).toHaveBeenCalledWith("joined", { game_id: 2, user: "alice" });
  });

  test("play-card: delega en playCard y hace broadcast a la sala en exito", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    const bob = makeSocket("s2", { userId: 2, username: "bob" });
    connectionHandler(alice);
    connectionHandler(bob);
    playCard.mockResolvedValue({ success: true, data: { message: "Card played successfully" } });

    // Act
    await alice.handlers["play-card"]({ gameId: 2, card: { color: "red", value: "5" } });

    // Assert: llama al service con (gameId, userId del token, carta)
    expect(playCard).toHaveBeenCalledWith(2, 1, { color: "red", value: "5" });
    expect(alice.emit).toHaveBeenCalledWith(
      "card-played",
      expect.objectContaining({ user: "alice", card: { color: "red", value: "5" } })
    );
    expect(bob.emit).toHaveBeenCalledWith("card-played", expect.objectContaining({ user: "alice" }));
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

  test("deal: delega en deck.service con las opciones", async () => {
    // Arrange
    const { connectionHandler, makeSocket } = buildHarness();
    const alice = makeSocket("s1", { userId: 1, username: "alice" });
    connectionHandler(alice);
    dealCardsForGame.mockResolvedValue({ success: true, data: { players_dealt: 3 } });

    // Act
    await alice.handlers.deal({ gameId: 2, options: { cardsPerPlayer: 7 } });

    // Assert
    expect(dealCardsForGame).toHaveBeenCalledWith(2, { cardsPerPlayer: 7 });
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
  });
});
