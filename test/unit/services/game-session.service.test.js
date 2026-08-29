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
  findPlayersByGame: jest.fn(),
  markPlayerReady: jest.fn(),
  unmarkPlayerReady: jest.fn(),
  areAllPlayersReady: jest.fn(),
  countPlayersInGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  createPlayer: jest.fn(),
  findPlayerByUserId: jest.fn(),
}));

// Estado en memoria del abandono: getState/saveState/recordLeaver/hasLeft se
// mockean; removePlayerFromState se mockea con una version MINIMA real (quita
// al jugador del orden) para que el service decida quien queda/gna.
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
  saveState: jest.fn(),
  recordLeaver: jest.fn(),
  hasLeft: jest.fn(() => false),
  expireFinishedState: jest.fn(),
  // withGameLock: passthrough (la serializacion se prueba aparte).
  withGameLock: async (gameId, fn) => fn(),
  removePlayerFromState: (state, userId) => ({
    ...state,
    playersOrder: state.playersOrder.filter((id) => id !== userId),
    hands: Object.fromEntries(Object.entries(state.hands || {}).filter(([id]) => id !== String(userId) && id !== userId)),
  }),
}));

jest.unstable_mockModule("../../../src/services/game-status.service.js", () => ({
  finishGameWithWinner: jest.fn(),
  finishGameNoWinner: jest.fn(),
}));

const { createGame, findGameById, updateGameById } =
  await import("../../../src/repositories/game.repository.js");
const {
  addPlayerToGame,
  removePlayerFromGame,
  findParticipation,
  findPlayersByGame,
  markPlayerReady,
  unmarkPlayerReady,
  areAllPlayersReady,
  countPlayersInGame,
} = await import("../../../src/repositories/game-player.repository.js");
const { createPlayer, findPlayerByUserId } =
  await import("../../../src/repositories/player.repository.js");
const { getState, saveState, recordLeaver, hasLeft, expireFinishedState } =
  await import("../../../src/repositories/game-state.repository.js");
const { finishGameWithWinner, finishGameNoWinner } =
  await import("../../../src/services/game-status.service.js");

const { validateCreateGameData } = await import("../../../src/validators/game-session.validator.js");
const {
  createGameForUser,
  joinGame,
  setPlayerReady,
  setPlayerUnready,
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

    test("retorna 409 cuando el usuario ya abandono esa partida (no re-join)", async () => {
      // Arrange: el usuario dejo el juego previamente (hasLeft true)
      findGameById.mockResolvedValue({ id: 1, status: "waiting", maxPlayers: 4 });
      countPlayersInGame.mockResolvedValue(1);
      findParticipation.mockResolvedValue(null);
      hasLeft.mockReturnValue(true);

      // Act
      const result = await joinGame(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.errors).toContain("No puedes volver a unirte a una partida que abandonaste.");
      expect(addPlayerToGame).not.toHaveBeenCalled();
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

  describe("setPlayerUnready (H35)", () => {
    test("quita el listo cuando el jugador esta en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting" });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });
      unmarkPlayerReady.mockResolvedValue(true);

      // Act
      const result = await setPlayerUnready(1, otherUser);

      // Assert
      expect(unmarkPlayerReady).toHaveBeenCalledWith(1, 2);
      expect(markPlayerReady).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, data: { message: "Player not ready" } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await setPlayerUnready(99, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(unmarkPlayerReady).not.toHaveBeenCalled();
    });

    test("retorna 404 cuando el usuario no esta en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting" });
      findParticipation.mockResolvedValue(null);

      // Act
      const result = await setPlayerUnready(1, otherUser);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(404);
      expect(unmarkPlayerReady).not.toHaveBeenCalled();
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
    test("abandona el juego, registra leaver y no finaliza si quedan >=2 jugadores", async () => {
      // Arrange: juego activo SIN partida repartida (getState null); quedan 2
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue(null);
      countPlayersInGame.mockResolvedValue(2);

      // Act
      const result = await leaveGame(1, otherUser);

      // Assert
      expect(removePlayerFromGame).toHaveBeenCalledWith(1, 2);
      expect(recordLeaver).toHaveBeenCalledWith(1, 2);
      expect(updateGameById).not.toHaveBeenCalled();
      expect(result).toEqual({
        success: true,
        data: { message: "User left the game successfully" },
      });
    });

    test("si queda 1 solo jugador tras un abandono, la partida termina SIN ganador (H31)", async () => {
      // Arrange: partida repartida con 2 jugadores; se va el jugador 2.
      // H31 revisado: un abandono no es una victoria — no se registra score
      // (antes se creaba una fila de victoria con 0 pts que contaminaba el
      // leaderboard con victorias fantasma).
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue({
        playersOrder: [1, 2],
        hands: {
          1: [{ color: "red", value: "5" }],
          2: [{ color: "blue", value: "7" }],
        },
        currentIndex: 0,
      });
      finishGameNoWinner.mockResolvedValue({ gameOver: true, winnerId: null });

      // Act
      const result = await leaveGame(1, otherUser);

      // Assert: la partida termina sin ganador y NO se crea score.
      expect(finishGameNoWinner).toHaveBeenCalledWith(1, expect.any(Object));
      expect(finishGameWithWinner).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data).toEqual({
        message: "User left the game successfully",
        game_over: true,
      });
    });

    test("si no queda ningun jugador, la partida termina sin ganador", async () => {
      // Arrange: partida repartida con un solo jugador (1) que se va
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 1 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue({
        playersOrder: [1],
        hands: { 1: [{ color: "red", value: "5" }] },
        currentIndex: 0,
      });
      finishGameNoWinner.mockResolvedValue({ gameOver: true, winnerId: null });

      // Act
      const result = await leaveGame(1, creator);

      // Assert
      expect(finishGameNoWinner).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({ message: "User left the game successfully", game_over: true });
    });

    test("una sala waiting que queda con <2 jugadores se finaliza (no queda colgada)", async () => {
      // Arrange: juego waiting sin repartir; el creador se va y no queda nadie
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 1 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue(null);
      countPlayersInGame.mockResolvedValue(0);

      // Act
      const result = await leaveGame(1, creator);

      // Assert
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "finished" });
      // H14: la sala murio; su memoria (estado + leavers) se purga.
      expect(expireFinishedState).toHaveBeenCalledWith(1);
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({ message: "User left the game successfully", game_over: true });
    });

    test("H34: si el CREADOR abandona una sala waiting con jugadores restantes, la creacion se transfiere", async () => {
      // Arrange: alice (1) crea la sala, bob (2) y carol (3) ya estan dentro;
      // alice se va y la sala sigue con 2 jugadores (no se finaliza).
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 1 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue(null);
      countPlayersInGame.mockResolvedValue(2);
      // findPlayersByGame ordena por joinedAt ASC: bob (joinedAt mas antiguo)
      // es el nuevo creador.
      findPlayersByGame.mockResolvedValue([
        { id: 6, gameId: 1, userId: 2, joinedAt: "2026-08-01T10:00:00Z" },
        { id: 7, gameId: 1, userId: 3, joinedAt: "2026-08-01T10:05:00Z" },
      ]);

      // Act
      const result = await leaveGame(1, creator);

      // Assert: el creatorId pasa al jugador que lleva mas tiempo (bob).
      expect(findPlayersByGame).toHaveBeenCalledWith(1);
      expect(updateGameById).toHaveBeenCalledWith(1, { creatorId: 2 });
      expect(result).toEqual({
        success: true,
        data: { message: "User left the game successfully" },
      });
    });

    test("H34: cuando el que abandona NO es el creador, no se transfiere la creacion", async () => {
      // Arrange: bob (2) abandona la sala waiting creada por alice (1).
      findGameById.mockResolvedValue({ id: 1, status: "waiting", creatorId: 1 });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 2 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue(null);
      countPlayersInGame.mockResolvedValue(2);

      // Act
      const result = await leaveGame(1, otherUser);

      // Assert: no se consulta ni transfiere el creador.
      expect(findPlayersByGame).not.toHaveBeenCalled();
      expect(updateGameById).not.toHaveBeenCalled();
      // H14: la sala sigue viva (2 jugadores), no se purga su memoria.
      expect(expireFinishedState).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });

    test("H34: en una partida activa/repartida no se transfiere la creacion", async () => {
      // Arrange: alice abandona una partida ACTIVE (estado en memoria), no una sala.
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });
      findParticipation.mockResolvedValue({ id: 5, gameId: 1, userId: 1 });
      removePlayerFromGame.mockResolvedValue(true);
      getState.mockReturnValue({
        playersOrder: [1, 2, 3],
        hands: {
          1: [{ color: "red", value: "5" }],
          2: [{ color: "blue", value: "7" }],
          3: [{ color: "green", value: "3" }],
        },
        currentIndex: 0,
      });

      // Act
      const result = await leaveGame(1, creator);

      // Assert: la transferencia es exclusiva de salas waiting.
      expect(findPlayersByGame).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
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

    test("H14: endGame marca el estado en memoria como finished (para que el TTL lo purgue)", async () => {
      // Arrange: partida repartida en memoria que el creador finaliza
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      getState.mockReturnValue({
        playersOrder: [1, 2],
        hands: { 1: [], 2: [{ color: "red", value: "5" }] },
        currentIndex: 0,
      });

      // Act
      const result = await endGame(1, creator);

      // Assert: el estado queda marcado finished (el TTL de H14 lo purgara)
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.status).toBe("finished");
    });

    test("H14: endGame sin estado en memoria no toca el repositorio de estado", async () => {
      // Arrange: sala sin repartir (getState null)
      findGameById.mockResolvedValue({ id: 1, status: "active", creatorId: 1 });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      getState.mockReturnValue(null);

      // Act
      const result = await endGame(1, creator);

      // Assert
      expect(result.success).toBe(true);
      expect(saveState).not.toHaveBeenCalled();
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
