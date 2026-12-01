import { jest } from "@jest/globals";

// MOCKEO ESM (patron del proyecto): el service depende del CONTRATO de los
// repositorios (game, player, score, game-state), no de su implementacion.
jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  updateGameById: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  findPlayerByUserId: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  createScore: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  saveState: jest.fn(),
}));
jest.unstable_mockModule("../../../src/middlewares/cache.instance.js", () => ({
  invalidateLeaderboard: jest.fn(),
}));

const { updateGameById } = await import("../../../src/repositories/game.repository.js");
const { findPlayerByUserId } = await import("../../../src/repositories/player.repository.js");
const { createScore } = await import("../../../src/repositories/score.repository.js");
const { saveState } = await import("../../../src/repositories/game-state.repository.js");
const { invalidateLeaderboard } = await import("../../../src/middlewares/cache.instance.js");
const {
  findWinner,
  cardScore,
  calculateScores,
  checkAndFinishGame,
  finishGameWithWinner,
  finishGameNoWinner,
} = await import("../../../src/services/game-status.service.js");

const buildState = (overrides = {}) => ({
  deck: [],
  hands: {
    1: [{ color: "red", value: "5" }],
    2: [
      { color: "green", value: "3" },
      { color: "blue", value: "7" },
    ],
    3: [{ color: "wild", value: "wild4" }],
  },
  playersOrder: [1, 2, 3],
  discardPile: [{ color: "yellow", value: "1" }],
  turnHistory: [],
  unoCalled: {},
  currentIndex: 0,
  direction: 1,
  ...overrides,
});

describe("game-status.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("findWinner (GENERADOR - Req. 7)", () => {
    test("entrega al primer jugador con la mano vacia", () => {
      // Arrange: jugador 1 no tiene cartas
      const state = buildState({
        hands: { 1: [], 2: [{ color: "red", value: "1" }], 3: [{ color: "blue", value: "2" }] },
      });

      // Act
      const first = findWinner(state).next();

      // Assert
      expect(first.done).toBe(false);
      expect(first.value).toBe(1);
    });

    test("no entrega a nadie cuando nadie tiene la mano vacia", () => {
      // Arrange
      const state = buildState();

      // Act / Assert
      expect([...findWinner(state)]).toHaveLength(0);
    });

    test("es perezoso: corta en el primer hallazgo", () => {
      // Arrange: todos con mano vacia
      const state = buildState({ hands: { 1: [], 2: [], 3: [] } });

      // Act: pedimos solo el primer resultado
      const first = findWinner(state).next();

      // Assert
      expect(first.value).toBe(1);
    });
  });

  describe("cardScore (funcion pura - puntaje UNO estandar)", () => {
    test("carta numerica vale su numero", () => {
      // Act / Assert
      expect(cardScore({ color: "red", value: "7" })).toBe(7);
      expect(cardScore({ color: "blue", value: "0" })).toBe(0);
    });

    test("Skip, Reverse y Draw Two valen 20", () => {
      // Act / Assert
      expect(cardScore({ color: "red", value: "skip" })).toBe(20);
      expect(cardScore({ color: "red", value: "reverse" })).toBe(20);
      expect(cardScore({ color: "red", value: "draw2" })).toBe(20);
    });

    test("Wild y Wild Draw Four valen 50", () => {
      // Act / Assert
      expect(cardScore({ color: "wild", value: "wild" })).toBe(50);
      expect(cardScore({ color: "wild", value: "wild4" })).toBe(50);
    });
  });

  describe("calculateScores (funcion pura)", () => {
    test("suma las cartas de los demas y se las atribuye al ganador", () => {
      // Arrange: ganador jugador 1; jugador 2 tiene 3+7=10; jugador 3 tiene wild4=50
      const state = buildState();

      // Act
      const result = calculateScores(state, 1);

      // Assert
      expect(result).toEqual({ winnerId: 1, total: 60 });
    });
  });

  describe("checkAndFinishGame", () => {
    test("retorna gameOver false cuando nadie tiene la mano vacia", async () => {
      // Arrange
      const state = buildState();

      // Act
      const result = await checkAndFinishGame(1, state);

      // Assert: no toca ningun repositorio
      expect(result).toEqual({ gameOver: false });
      expect(updateGameById).not.toHaveBeenCalled();
      expect(saveState).not.toHaveBeenCalled();
    });

    test("finaliza la partida, registra el score y guarda el estado", async () => {
      // Arrange: jugador 1 gano (mano vacia)
      const state = buildState({
        hands: { 1: [], 2: [{ color: "green", value: "3" }], 3: [{ color: "wild", value: "wild4" }] },
      });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      findPlayerByUserId.mockResolvedValue({ id: 10, userId: 1 });
      createScore.mockResolvedValue({ id: 1 });

      // Act
      const result = await checkAndFinishGame(1, state);

      // Assert
      expect(result).toEqual({ gameOver: true, winnerId: 1, total: 53 }); // 3 + 50
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "finished" });
      expect(findPlayerByUserId).toHaveBeenCalledWith(1);
      expect(createScore).toHaveBeenCalledWith({ playerId: 10, gameId: 1, score: 53 });
      // H2: al persistirse el score, el leaderboard cacheado se invalida.
      expect(invalidateLeaderboard).toHaveBeenCalledTimes(1);
      const saved = saveState.mock.calls[0][1];
      expect(saved.status).toBe("finished");
      expect(saved.winnerId).toBe(1);
    });

    test("no vuelve a finalizar una partida ya terminada (H30: idempotente)", async () => {
      // Arrange: el estado ya quedo marcado como finished por un evento previo
      // (p. ej. dos play-card concurrentes serializados por el mutex).
      const state = buildState({
        hands: { 1: [], 2: [{ color: "green", value: "3" }] },
        status: "finished",
      });

      // Act
      const result = await checkAndFinishGame(1, state);

      // Assert: no persiste NADA (no hay doble score).
      expect(result).toEqual({ gameOver: false });
      expect(updateGameById).not.toHaveBeenCalled();
      expect(createScore).not.toHaveBeenCalled();
      expect(saveState).not.toHaveBeenCalled();
    });
  });

  describe("finishGameWithWinner (reuso: abandono con <2 jugadores)", () => {
    test("declara ganador, persiste el score y el estado final", async () => {
      // Arrange: jugador 1 es el ultimo que quedo; jugador 2 se fue (sin mano)
      const state = buildState({
        playersOrder: [1],
        hands: { 1: [{ color: "red", value: "5" }] },
      });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      findPlayerByUserId.mockResolvedValue({ id: 10, userId: 1 });
      createScore.mockResolvedValue({ id: 1 });

      // Act
      const result = await finishGameWithWinner(1, state, 1);

      // Assert
      expect(result).toEqual({ gameOver: true, winnerId: 1, total: 0 });
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "finished" });
      expect(createScore).toHaveBeenCalledWith({ playerId: 10, gameId: 1, score: 0 });
      const saved = saveState.mock.calls[0][1];
      expect(saved.status).toBe("finished");
      expect(saved.winnerId).toBe(1);
      expect(saved.scores).toBe(0);
    });

    test("un score duplicado por la constraint unica no rompe la finalizacion (H30)", async () => {
      // Arrange: el score ya existia (p. ej. evento concurrente previo).
      const state = buildState({ playersOrder: [1], hands: { 1: [] } });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      findPlayerByUserId.mockResolvedValue({ id: 10, userId: 1 });
      const uniqueError = new Error("duplicate key value violates unique constraint");
      uniqueError.name = "SequelizeUniqueConstraintError";
      createScore.mockRejectedValue(uniqueError);

      // Act: no debe lanzar (idempotente).
      const result = await finishGameWithWinner(1, state, 1);

      // Assert
      expect(result).toEqual({ gameOver: true, winnerId: 1, total: 0 });
      // H2: el score NO se persistio (duplicado), la cache ya estaba fresca.
      expect(invalidateLeaderboard).not.toHaveBeenCalled();
      const saved = saveState.mock.calls[0][1];
      expect(saved.status).toBe("finished");
    });

    test("re-lanza errores que NO son de constraint unica", async () => {
      // Arrange
      const state = buildState({ playersOrder: [1], hands: { 1: [] } });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      findPlayerByUserId.mockResolvedValue({ id: 10, userId: 1 });
      createScore.mockRejectedValue(new Error("db connection refused"));

      // Act / Assert
      await expect(finishGameWithWinner(1, state, 1)).rejects.toThrow("db connection refused");
    });
  });

  describe("finishGameNoWinner (0 jugadores tras abandono)", () => {
    test("finaliza la partida sin ganador ni score", async () => {
      // Arrange: no queda ningun jugador
      const state = buildState({ playersOrder: [], hands: {} });
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });

      // Act
      const result = await finishGameNoWinner(1, state);

      // Assert
      expect(result).toEqual({ gameOver: true, winnerId: null });
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "finished" });
      expect(createScore).not.toHaveBeenCalled();
      const saved = saveState.mock.calls[0][1];
      expect(saved.status).toBe("finished");
      expect(saved.winnerId).toBeUndefined();
    });
  });
});
