import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  createGame: jest.fn(),
  findGameById: jest.fn(),
  updateGameById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/game-player.repository.js", () => ({
  addPlayerToGame: jest.fn(),
  removePlayerFromGame: jest.fn(),
  findParticipation: jest.fn(),
  markPlayerReady: jest.fn(),
  areAllPlayersReady: jest.fn(),
  countPlayersInGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  createPlayer: jest.fn(),
  findPlayerByUserId: jest.fn(),
}));

const { createGame, findGameById, updateGameById } =
  await import("../../../src/repositories/game.repository.js");
const {
  addPlayerToGame,
  removePlayerFromGame,
  findParticipation,
  markPlayerReady,
  areAllPlayersReady,
  countPlayersInGame,
} = await import("../../../src/repositories/game-player.repository.js");
const { createPlayer, findPlayerByUserId } =
  await import("../../../src/repositories/player.repository.js");

const { validateCreateGameData } = await import("../../../src/validators/game-session.validator.js");
const {
  createGameForUser,
  joinGame,
  setPlayerReady,
  startGame,
  leaveGame,
  endGame,
} = await import("../../../src/services/game-session.service.js");

const creator = { userId: 1, username: "alice", email: "alice@example.com" };
const otherUser = { userId: 2, username: "bob", email: "bob@example.com" };

describe("game-session.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateCreateGameData", () => {
    test("retorna valido cuando los datos son correctos", () => {
      // Arrange
      const data = { title: "UNO", maxPlayers: 4 };

      // Act
      const result = validateCreateGameData(data);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna error cuando falta el titulo", () => {
      // Arrange
      const data = { maxPlayers: 4 };

      // Act
      const result = validateCreateGameData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El titulo es obligatorio.");
    });

    test("retorna error cuando maxPlayers es menor a 2", () => {
      // Arrange
      const data = { title: "UNO", maxPlayers: 1 };

      // Act
      const result = validateCreateGameData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(
        "El numero maximo de jugadores debe ser un entero mayor o igual a 2."
      );
    });

    test("acumula multiples errores", () => {
      // Arrange
      const data = { title: "", maxPlayers: 1 };

      // Act
      const result = validateCreateGameData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });

  describe("createGameForUser", () => {
    test("crea el juego, asegura el player y une al creador", async () => {
      // Arrange
      createGame.mockResolvedValue({ id: 10, title: "UNO", creatorId: 1 });
      findPlayerByUserId.mockResolvedValue(null);
      createPlayer.mockResolvedValue({ id: 1, userId: 1 });
      addPlayerToGame.mockResolvedValue({ id: 1 });

      // Act
      const result = await createGameForUser({ title: "UNO", maxPlayers: 4 }, creator);

      // Assert
      expect(createGame).toHaveBeenCalledWith({
        title: "UNO",
        maxPlayers: 4,
        creatorId: 1,
      });
      expect(findPlayerByUserId).toHaveBeenCalledWith(1);
      expect(createPlayer).toHaveBeenCalledWith({
        name: "alice",
        email: "alice@example.com",
        userId: 1,
      });
      expect(addPlayerToGame).toHaveBeenCalledWith(10, 1);
      expect(result).toEqual({
        success: true,
        data: { message: "Game created successfully", game_id: 10 },
      });
    });

    test("no crea el player si el usuario ya tiene uno", async () => {
      // Arrange
      createGame.mockResolvedValue({ id: 10, title: "UNO", creatorId: 1 });
      findPlayerByUserId.mockResolvedValue({ id: 7, userId: 1 });
      addPlayerToGame.mockResolvedValue({ id: 1 });

      // Act
      const result = await createGameForUser({ title: "UNO", maxPlayers: 4 }, creator);

      // Assert
      expect(createPlayer).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test("retorna 400 cuando la validacion falla", async () => {
      // Act
      const result = await createGameForUser({ title: "", maxPlayers: 1 }, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(createGame).not.toHaveBeenCalled();
    });
  });

  describe("joinGame", () => {
    test("une al usuario cuando el juego existe, esta waiting, no lleno y no esta dentro", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", maxPlayers: 4 });
      countPlayersInGame.mockResolvedValue(1);
      findParticipation.mockResolvedValue(null);
      findPlayerByUserId.mockResolvedValue({ id: 2, userId: 2 });
      addPlayerToGame.mockResolvedValue({ id: 1 });

      // Act
      const result = await joinGame(1, otherUser);

      // Assert
      expect(addPlayerToGame).toHaveBeenCalledWith(1, 2);
      expect(result).toEqual({
        success: true,
        data: { message: "User joined the game successfully" },
      });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await joinGame(99, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(addPlayerToGame).not.toHaveBeenCalled();
    });

    test("retorna 409 cuando el juego no esta en waiting", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active", maxPlayers: 4 });

      // Act
      const result = await joinGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test("retorna 409 cuando el juego esta lleno", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", maxPlayers: 2 });
      countPlayersInGame.mockResolvedValue(2);

      // Act
      const result = await joinGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.errors).toContain("El juego esta lleno.");
    });

    test("retorna 409 cuando el usuario ya esta en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", maxPlayers: 4 });
      countPlayersInGame.mockResolvedValue(1);
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });

      // Act
      const result = await joinGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.errors).toContain("El usuario ya esta en el juego.");
    });
  });

  describe("setPlayerReady", () => {
    test("marca al jugador como listo cuando esta en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting" });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });
      markPlayerReady.mockResolvedValue(true);

      // Act
      const result = await setPlayerReady(1, otherUser);

      // Assert
      expect(markPlayerReady).toHaveBeenCalledWith(1, 2);
      expect(result).toEqual({ success: true, data: { message: "Player ready" } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await setPlayerReady(99, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("retorna 404 cuando el usuario no esta en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting" });
      findParticipation.mockResolvedValue(null);

      // Act
      const result = await setPlayerReady(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(markPlayerReady).not.toHaveBeenCalled();
    });
  });

  describe("startGame", () => {
    test("inicia el juego cuando el creador, waiting, >=2 jugadores y todos listos", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      countPlayersInGame.mockResolvedValue(2);
      areAllPlayersReady.mockResolvedValue(true);
      updateGameById.mockResolvedValue({ id: 1, status: "active" });

      // Act
      const result = await startGame(1, creator);

      // Assert
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "active" });
      expect(result).toEqual({ success: true, data: { message: "Game started successfully" } });
    });

    test("retorna 403 cuando el caller no es el creador", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });

      // Act
      const result = await startGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(403);
      expect(updateGameById).not.toHaveBeenCalled();
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await startGame(99, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("retorna 409 cuando el juego no esta en waiting", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });

      // Act
      const result = await startGame(1, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test("retorna 409 cuando hay menos de 2 jugadores", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      countPlayersInGame.mockResolvedValue(1);

      // Act
      const result = await startGame(1, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(updateGameById).not.toHaveBeenCalled();
    });

    test("retorna 409 cuando no todos estan listos", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      countPlayersInGame.mockResolvedValue(2);
      areAllPlayersReady.mockResolvedValue(false);

      // Act
      const result = await startGame(1, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(updateGameById).not.toHaveBeenCalled();
    });

    test("retorna 409 cuando el creador aun no se ha marcado listo", async () => {
      // Arrange: hay 2 jugadores, pero el creador (alice, userId 1) no esta ready.
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      countPlayersInGame.mockResolvedValue(2);
      areAllPlayersReady.mockResolvedValue(false);

      // Act
      const result = await startGame(1, creator);

      // Assert
      expect(countPlayersInGame).toHaveBeenCalledWith(1);
      expect(areAllPlayersReady).toHaveBeenCalledWith(1);
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(updateGameById).not.toHaveBeenCalled();
    });
  });

  describe("leaveGame", () => {
    test("abandona el juego cuando el usuario esta dentro", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });
      removePlayerFromGame.mockResolvedValue(true);

      // Act
      const result = await leaveGame(1, otherUser);

      // Assert
      expect(removePlayerFromGame).toHaveBeenCalledWith(1, 2);
      expect(result).toEqual({
        success: true,
        data: { message: "User left the game successfully" },
      });
    });

    test("permite que el creador abandone un juego activo sin cancelarlo", async () => {
      // Arrange: el creador (userId 1) abandona un juego en progreso.
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 1 });
      removePlayerFromGame.mockResolvedValue(true);

      // Act
      const result = await leaveGame(1, creator);

      // Assert
      expect(removePlayerFromGame).toHaveBeenCalledWith(1, 1);
      expect(updateGameById).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        data: { message: "User left the game successfully" },
      });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await leaveGame(99, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("retorna 404 cuando el usuario no esta en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findParticipation.mockResolvedValue(null);

      // Act
      const result = await leaveGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("retorna 409 cuando el juego ya finalizo", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "finished" });

      // Act
      const result = await leaveGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(removePlayerFromGame).not.toHaveBeenCalled();
    });
  });

  describe("endGame", () => {
    test("finaliza el juego cuando el creador y el juego esta activo", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });

      // Act
      const result = await endGame(1, creator);

      // Assert
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "finished" });
      expect(result).toEqual({ success: true, data: { message: "Game ended successfully" } });
    });

    test("retorna 403 cuando el caller no es el creador", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });

      // Act
      const result = await endGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(403);
      expect(updateGameById).not.toHaveBeenCalled();
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await endGame(99, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
    });

    test("retorna 409 cuando el juego no esta en progreso", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });

      // Act
      const result = await endGame(1, creator);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(updateGameById).not.toHaveBeenCalled();
    });
  });
});
