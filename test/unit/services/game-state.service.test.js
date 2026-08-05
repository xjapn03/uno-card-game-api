import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  findGameById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/game-player.repository.js", () => ({
  findPlayersByGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/user.repository.js", () => ({
  findUserById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  findPlayerById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/card.repository.js", () => ({
  findLatestCardByGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  findScoresByGame: jest.fn(),
}));

const { findGameById } = await import("../../../src/repositories/game.repository.js");
const { findPlayersByGame } = await import("../../../src/repositories/game-player.repository.js");
const { findUserById } = await import("../../../src/repositories/user.repository.js");
const { findPlayerById } = await import("../../../src/repositories/player.repository.js");
const { findLatestCardByGame } = await import("../../../src/repositories/card.repository.js");
const { findScoresByGame } = await import("../../../src/repositories/score.repository.js");

const {
  getGameStatus,
  getPlayersInGame,
  getCurrentPlayer,
  getTopCard,
  getGameScores,
} = await import("../../../src/services/game-state.service.js");

describe("game-state.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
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

  describe("getPlayersInGame", () => {
    test("retorna los usernames de los jugadores del juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 2, status: "active" });
      findPlayersByGame.mockResolvedValue([
        { gameId: 2, userId: 1, joinedAt: "2026-08-05T22:10:00Z" },
        { gameId: 2, userId: 2, joinedAt: "2026-08-05T22:12:00Z" },
      ]);
      findUserById.mockImplementation(async (id) =>
        id === 1 ? { id: 1, username: "alice" } : { id: 2, username: "bob" }
      );

      // Act
      const result = await getPlayersInGame(2);

      // Assert
      expect(result).toEqual({
        success: true,
        data: { game_id: 2, players: ["alice", "bob"] },
      });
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
      findPlayerById.mockImplementation(async (id) =>
        id === 1 ? { id: 1, userId: 1 } : { id: 2, userId: 2 }
      );
      findUserById.mockImplementation(async (id) =>
        id === 1 ? { id: 1, username: "alice" } : { id: 2, username: "bob" }
      );

      // Act
      const result = await getGameScores(2);

      // Assert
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
      findPlayerById.mockResolvedValue({ id: 1, userId: 1 });
      findUserById.mockResolvedValue({ id: 1, username: "alice" });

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

      // Act
      const result = await getGameScores(2);

      // Assert
      expect(result).toEqual({ success: true, data: { game_id: 2, scores: {} } });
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
});
