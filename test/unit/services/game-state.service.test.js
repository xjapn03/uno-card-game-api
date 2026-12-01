import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  findGameById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/game-player.repository.js", () => ({
  findPlayersByGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/user.repository.js", () => ({
  findUserById: jest.fn(),
  findUsersByIds: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  findPlayerById: jest.fn(),
  findPlayersByIds: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/card.repository.js", () => ({
  findLatestCardByGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  findScoresByGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
}));

const { findGameById } = await import("../../../src/repositories/game.repository.js");
const { findPlayersByGame } = await import("../../../src/repositories/game-player.repository.js");
const { findUserById, findUsersByIds } = await import("../../../src/repositories/user.repository.js");
const { findPlayerById, findPlayersByIds } = await import("../../../src/repositories/player.repository.js");
const { findLatestCardByGame } = await import("../../../src/repositories/card.repository.js");
const { findScoresByGame } = await import("../../../src/repositories/score.repository.js");
const { getState } = await import("../../../src/repositories/game-state.repository.js");

const {
  getGameStatus,
  getPlayersInGame,
  getCurrentPlayer,
  getTopCard,
  getGameScores,
  getPlayerHand,
  getGameHistory,
} = await import("../../../src/services/game-state.service.js");

describe("game-state.service", () => {
  beforeEach(() => {
    // resetAllMocks (no clearAllMocks): tambien resetea mockReturnValue de
    // getState, evitando que el estado en memoria "se filtre" entre tests.
    jest.resetAllMocks();
  });

  describe("getGameStatus", () => {
    test("retorna el estado del juego cuando existe", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });

      // Act
      const result = await getGameStatus(2);

      // Assert
      expect(findGameById).toHaveBeenCalledWith(2);
      expect(result).toEqual({ success: true, data: { game_id: 2, state: "active" } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getGameStatus(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });

  describe("getGameStatus (con partida en memoria - Req. 8)", () => {
    test("retorna el estado completo publico de la partida en memoria", async () => {
      // Arrange: hay una partida repartida (estado en memoria)
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        deck: Array.from({ length: 86 }, () => ({ color: "red", value: "1" })),
        hands: {
          1: Array.from({ length: 7 }, () => ({ color: "red", value: "1" })),
          2: [{ color: "blue", value: "7" }],
          3: [{ color: "green", value: "3" }],
        },
        playersOrder: [1, 2, 3],
        discardPile: [{ color: "yellow", value: "5" }],
        turnHistory: [{ type: "deal", at: "2026-08-22T00:00:00Z" }],
        unoCalled: { 2: true },
        currentIndex: 0,
        direction: 1,
      });
      // H9: el current player se resuelve individual; el roster con UNA query batch.
      findUserById.mockResolvedValue({ id: 1, username: "alice" });
      findUsersByIds.mockResolvedValue([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
        { id: 3, username: "carlos" },
      ]);

      // Act
      const result = await getGameStatus(2);

      // Assert: expone conteos de manos (no las cartas ajenas), top card,
      // turno actual, direccion, mazo restante e historial.
      expect(result.success).toBe(true);
      // H9: los usernames del roster se resuelven con UNA query batch.
      expect(findUsersByIds).toHaveBeenCalledWith([1, 2, 3]);
      expect(result.data).toEqual({
        game_id: 2,
        state: "active",
        current_player: "alice",
        direction: 1,
        players: {
          alice: { cards: 7, uno_called: false },
          bob: { cards: 1, uno_called: true },
          carlos: { cards: 1, uno_called: false },
        },
        top_card: { color: "yellow", value: "5" },
        deck_remaining: 86,
        turn_history: [{ type: "deal", at: "2026-08-22T00:00:00Z" }],
        winner: null,
        scores: null,
        active_color: null,
      });
    });

    test("expone el color activo tras un comodin", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        deck: [],
        hands: { 1: [{ color: "blue", value: "7" }], 2: [{ color: "green", value: "3" }] },
        playersOrder: [1, 2],
        discardPile: [{ color: "wild", value: "wild" }],
        turnHistory: [],
        unoCalled: {},
        currentIndex: 1,
        direction: 1,
        activeColor: "red",
      });
      findUserById.mockResolvedValue({ id: 2, username: "bob" });
      findUsersByIds.mockResolvedValue([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
      ]);

      // Act
      const result = await getGameStatus(2);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data.active_color).toBe("red");
      expect(result.data.current_player).toBe("bob");
    });

    test("incluye ganador y puntajes cuando la partida termino", async () => {
      // Arrange: partida finalizada con ganador alice (57 puntos)
      findGameById.mockResolvedValue({ id: 2, status: "finished" });
      getState.mockReturnValue({
        deck: [],
        hands: { 1: [], 2: [{ color: "blue", value: "7" }], 3: [{ color: "wild", value: "wild4" }] },
        playersOrder: [1, 2, 3],
        discardPile: [{ color: "red", value: "5" }],
        turnHistory: [],
        unoCalled: {},
        currentIndex: 1,
        direction: -1,
        winnerId: 1,
        scores: 57,
      });
      findUserById.mockResolvedValue({ id: 2, username: "bob" });
      findUsersByIds.mockResolvedValue([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
        { id: 3, username: "carlos" },
      ]);

      // Act
      const result = await getGameStatus(2);

      // Assert
      expect(result.data.state).toBe("finished");
      expect(result.data.winner).toBe("alice");
      expect(result.data.scores).toEqual({ alice: 57 });
    });

    test("expone el score por username aunque sea 0 (fix: abandono con ultimo jugador)", async () => {
      // Arrange: partida finalizada con ganador bob y score 0
      findGameById.mockResolvedValue({ id: 2, status: "finished" });
      getState.mockReturnValue({
        deck: [],
        hands: { 2: [{ color: "red", value: "5" }] },
        playersOrder: [2],
        discardPile: [{ color: "wild", value: "wild" }],
        turnHistory: [],
        unoCalled: {},
        currentIndex: 0,
        direction: 1,
        winnerId: 2,
        scores: 0,
      });
      findUserById.mockResolvedValue({ id: 2, username: "bob" });
      findUsersByIds.mockResolvedValue([{ id: 2, username: "bob" }]);

      // Act
      const result = await getGameStatus(2);

      // Assert
      expect(result.data.winner).toBe("bob");
      expect(result.data.scores).toEqual({ bob: 0 });
    });

    test("resuelve el ganador aunque ya no este en playersOrder (H9: abandono)", async () => {
      // Arrange: alice gano pero ya no esta en el roster (abandono posterior)
      findGameById.mockResolvedValue({ id: 2, status: "finished" });
      getState.mockReturnValue({
        deck: [],
        hands: { 2: [{ color: "red", value: "5" }], 3: [{ color: "blue", value: "7" }] },
        playersOrder: [2, 3],
        discardPile: [{ color: "wild", value: "wild" }],
        turnHistory: [],
        unoCalled: {},
        currentIndex: 0,
        direction: 1,
        winnerId: 1,
        scores: 57,
      });
      findUserById.mockResolvedValue({ id: 2, username: "bob" });
      findUsersByIds.mockResolvedValue([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
        { id: 3, username: "carlos" },
      ]);

      // Act
      const result = await getGameStatus(2);

      // Assert: la query batch incluye winnerId aunque no este en playersOrder
      expect(findUsersByIds).toHaveBeenCalledWith([2, 3, 1]);
      expect(result.data.winner).toBe("alice");
      expect(result.data.scores).toEqual({ alice: 57 });
      expect(result.data.players).toEqual({
        bob: { cards: 1, uno_called: false },
        carlos: { cards: 1, uno_called: false },
      });
    });
  });

  describe("getPlayersInGame", () => {
    test("retorna el roster de jugadores con user_id e is_ready", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findPlayersByGame.mockResolvedValue([
        { gameId: 2, userId: 1, isReady: false, joinedAt: "2026-08-05T22:10:00Z" },
        { gameId: 2, userId: 2, isReady: true, joinedAt: "2026-08-05T22:12:00Z" },
      ]);
      // H9: el roster completo se resuelve con UNA query batch.
      findUsersByIds.mockResolvedValue([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
      ]);

      // Act
      const result = await getPlayersInGame(2);

      // Assert
      expect(findUsersByIds).toHaveBeenCalledWith([1, 2]);
      expect(findUserById).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        data: {
          game_id: 2,
          players: [
            { user_id: 1, user: "alice", is_ready: false },
            { user_id: 2, user: "bob", is_ready: true },
          ],
        },
      });
    });

    test("omite participaciones cuyo usuario no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findPlayersByGame.mockResolvedValue([{ gameId: 2, userId: 99, isReady: false }]);
      // H9: la query batch devuelve [] y la participacion se omite.
      findUsersByIds.mockResolvedValue([]);

      // Act
      const result = await getPlayersInGame(2);

      // Assert
      expect(result).toEqual({ success: true, data: { game_id: 2, players: [] } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getPlayersInGame(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });

  describe("getCurrentPlayer", () => {
    test("retorna el jugador que se unio primero", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findPlayersByGame.mockResolvedValue([
        { gameId: 2, userId: 1, joinedAt: "2026-08-05T22:12:00Z" },
        { gameId: 2, userId: 2, joinedAt: "2026-08-05T22:10:00Z" },
      ]);
      findUserById.mockResolvedValue({ id: 2, username: "bob" });

      // Act
      const result = await getCurrentPlayer(2);

      // Assert
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, current_player: "bob" },
      });
    });

    test("con partida en memoria retorna el jugador en turno REAL (Gap 4)", async () => {
      // Arrange: el estado en memoria dice que el turno es del jugador 2 (index 1)
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        playersOrder: [1, 2, 3],
        currentIndex: 1,
        discardPile: [],
      });
      findUserById.mockResolvedValue({ id: 2, username: "bob" });

      // Act
      const result = await getCurrentPlayer(2);

      // Assert: usa el estado en memoria, no joinedAt de la BD
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, current_player: "bob" },
      });
    });

    test("retorna current_player null cuando no hay jugadores", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findPlayersByGame.mockResolvedValue([]);

      // Act
      const result = await getCurrentPlayer(2);

      // Assert
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, current_player: null },
      });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getCurrentPlayer(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });

  describe("getTopCard", () => {
    test("retorna la carta mas reciente del juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findLatestCardByGame.mockResolvedValue({ id: 8, color: "green", value: "+2", gameId: 2 });

      // Act
      const result = await getTopCard(2);

      // Assert
      expect(findLatestCardByGame).toHaveBeenCalledWith(2);
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, top_card: { color: "green", value: "+2" } },
      });
    });

    test("retorna top_card null cuando no hay cartas", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findLatestCardByGame.mockResolvedValue(null);

      // Act
      const result = await getTopCard(2);

      // Assert
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, top_card: null },
      });
    });

    test("con partida en memoria retorna la carta superior REAL (Gap 4)", async () => {
      // Arrange: el estado en memoria tiene la pila de descarte real
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        playersOrder: [1, 2],
        currentIndex: 0,
        discardPile: [{ color: "blue", value: "7" }, { color: "yellow", value: "3" }],
      });

      // Act
      const result = await getTopCard(2);

      // Assert: la ultima de la pila en memoria, NO la tabla DB historica
      expect(findLatestCardByGame).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, top_card: { color: "yellow", value: "3" } },
      });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getTopCard(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });

  describe("getGameScores", () => {
    test("retorna los scores agrupados por username", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findScoresByGame.mockResolvedValue([
        { id: 1, playerId: 1, gameId: 2, score: 120 },
        { id: 2, playerId: 2, gameId: 2, score: 80 },
      ]);
      // H9: players y usernames con UNA query batch cada uno.
      findPlayersByIds.mockResolvedValue([
        { id: 1, userId: 1 },
        { id: 2, userId: 2 },
      ]);
      findUsersByIds.mockResolvedValue([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
      ]);

      // Act
      const result = await getGameScores(2);

      // Assert
      expect(findPlayersByIds).toHaveBeenCalledWith([1, 2]);
      expect(findUsersByIds).toHaveBeenCalledWith([1, 2]);
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, scores: { alice: 120, bob: 80 } },
      });
    });

    test("suma scores repetidos del mismo jugador", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findScoresByGame.mockResolvedValue([
        { id: 1, playerId: 1, gameId: 2, score: 100 },
        { id: 2, playerId: 1, gameId: 2, score: 50 },
      ]);
      findPlayersByIds.mockResolvedValue([{ id: 1, userId: 1 }]);
      findUsersByIds.mockResolvedValue([{ id: 1, username: "alice" }]);

      // Act
      const result = await getGameScores(2);

      // Assert
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, scores: { alice: 150 } },
      });
    });

    test("retorna scores vacio cuando el juego no tiene scores", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findScoresByGame.mockResolvedValue([]);
      // H9: las queries batch se llaman con [] y devuelven [].
      findPlayersByIds.mockResolvedValue([]);
      findUsersByIds.mockResolvedValue([]);

      // Act
      const result = await getGameScores(2);

      // Assert
      expect(result).toEqual({ success: true, data: { game_id: 2, scores: {} } });
    });

    test("con partida finalizada en memoria devuelve el puntaje del ganador (Req. 11)", async () => {
      // Arrange: el estado en memoria tiene winnerId y scores (alice gano con 57)
      findGameById.mockResolvedValue({ id: 2, status: "finished" });
      getState.mockReturnValue({
        playersOrder: [1, 2, 3],
        currentIndex: 1,
        direction: 1,
        winnerId: 1,
        scores: 57,
      });
      findUserById.mockResolvedValue({ id: 1, username: "alice" });

      // Act
      const result = await getGameScores(2);

      // Assert: usa la fuente de verdad en memoria, no la BD historica
      expect(findScoresByGame).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: { game_id: 2, scores: { alice: 57 } } });
    });

    test("con partida en memoria NO finalizada usa la BD historica (sin romper el contrato)", async () => {
      // Arrange: hay estado en memoria (partida en curso) pero sin winner/scores
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({ playersOrder: [1, 2], currentIndex: 0, direction: 1, discardPile: [] });
      findScoresByGame.mockResolvedValue([{ id: 1, playerId: 1, gameId: 2, score: 120 }]);
      findPlayersByIds.mockResolvedValue([{ id: 1, userId: 1 }]);
      findUsersByIds.mockResolvedValue([{ id: 1, username: "alice" }]);

      // Act
      const result = await getGameScores(2);

      // Assert
      expect(result).toEqual({ success: true, data: { game_id: 2, scores: { alice: 120 } } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getGameScores(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });

  describe("getPlayerHand (Req. 9 - solo la mano del autenticado)", () => {
    test("retorna la mano del jugador autenticado", async () => {
      // Arrange: partida repartida con la mano del jugador 2
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        deck: [],
        hands: {
          1: [{ color: "red", value: "5" }],
          2: [{ color: "blue", value: "7" }, { color: "green", value: "3" }],
        },
        playersOrder: [1, 2],
        discardPile: [{ color: "yellow", value: "1" }],
        turnHistory: [],
        unoCalled: {},
        currentIndex: 0,
        direction: 1,
      });

      // Act
      const result = await getPlayerHand(2, 2);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data).toEqual({
        game_id: 2,
        user_id: 2,
        count: 2,
        hand: [
          { color: "blue", value: "7" },
          { color: "green", value: "3" },
        ],
      });
    });

    test("retorna 409 cuando el juego no tiene una partida repartida", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue(null);

      // Act
      const result = await getPlayerHand(2, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test("retorna 404 cuando el jugador no participa en el juego", async () => {
      // Arrange: jugador 99 no esta en la partida
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        deck: [],
        hands: { 1: [{ color: "red", value: "5" }], 2: [{ color: "blue", value: "7" }] },
        playersOrder: [1, 2],
        discardPile: [{ color: "yellow", value: "1" }],
        turnHistory: [],
        unoCalled: {},
        currentIndex: 0,
        direction: 1,
      });

      // Act
      const result = await getPlayerHand(2, 99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(result.errors).toContain("El jugador no participa en este juego.");
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getPlayerHand(99, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });

  describe("getGameHistory (Req. 10)", () => {
    test("retorna el historial de movimientos de la partida en memoria", async () => {
      // Arrange
      const history = [
        { type: "play", userId: 1, card: { color: "red", value: "5" }, at: "2026-08-22T00:00:00Z" },
        { type: "draw", userId: 2, card: { color: "blue", value: "7" }, at: "2026-08-22T00:01:00Z" },
      ];
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({ turnHistory: history });

      // Act
      const result = await getGameHistory(2);

      // Assert
      // H25: el historial PUBLICO omite la carta robada en las entradas draw.
      expect(result).toEqual({
        success: true,
        data: {
          game_id: 2,
          turn_history: [
            { type: "play", userId: 1, card: { color: "red", value: "5" }, at: "2026-08-22T00:00:00Z" },
            { type: "draw", userId: 2, at: "2026-08-22T00:01:00Z" },
          ],
        },
      });
    });

    test("el historial publico nunca expone la carta de una entrada draw (H25)", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({
        turnHistory: [
          { type: "draw", userId: 3, card: { color: "yellow", value: "9" }, at: "t1" },
          { type: "challenge", challengerId: 1, challengedUserId: 3, cards: [], at: "t2" },
        ],
      });

      // Act
      const result = await getGameHistory(2);

      // Assert
      const drawEntry = result.data.turn_history.find((entry) => entry.type === "draw");
      expect(drawEntry).not.toHaveProperty("card");
      // Las demas entradas se preservan intactas.
      const challenge = result.data.turn_history.find((entry) => entry.type === "challenge");
      expect(challenge).toHaveProperty("challengedUserId");
    });

    test("retorna historial vacio cuando la partida recien inicio", async () => {
      // Arrange: el reparto inicializa el historial en []
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue({ turnHistory: [] });

      // Act
      const result = await getGameHistory(2);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data.turn_history).toEqual([]);
    });

    test("retorna 409 cuando el juego no tiene una partida repartida", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      getState.mockReturnValue(null);

      // Act
      const result = await getGameHistory(2);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getGameHistory(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });
  });
});
