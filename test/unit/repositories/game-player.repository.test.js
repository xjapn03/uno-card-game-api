import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/game-player.model.js", () => ({
  GamePlayer: {
    create: jest.fn(),
    destroy: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
}));

const { GamePlayer } = await import("../../../src/models/game-player.model.js");
const {
  addPlayerToGame,
  removePlayerFromGame,
  findPlayersByGame,
  findParticipation,
  markPlayerReady,
  unmarkPlayerReady,
  areAllPlayersReady,
  countPlayersInGame,
} = await import("../../../src/repositories/game-player.repository.js");

describe("game-player.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("addPlayerToGame", () => {
    test("llama a GamePlayer.create y retorna un objeto plano", async () => {
      // Arrange
      const mockParticipation = { toJSON: () => ({ id: 1, gameId: 1, userId: 2 }) };
      GamePlayer.create.mockResolvedValue(mockParticipation);

      // Act
      const result = await addPlayerToGame(1, 2);

      // Assert
      expect(GamePlayer.create).toHaveBeenCalledWith({ gameId: 1, userId: 2 });
      expect(result).toEqual({ id: 1, gameId: 1, userId: 2 });
    });
  });

  describe("removePlayerFromGame", () => {
    test("retorna true cuando se elimina al menos una fila", async () => {
      // Arrange
      GamePlayer.destroy.mockResolvedValue(1);

      // Act
      const result = await removePlayerFromGame(1, 2);

      // Assert
      expect(GamePlayer.destroy).toHaveBeenCalledWith({ where: { gameId: 1, userId: 2 } });
      expect(result).toBe(true);
    });

    test("retorna false cuando no hay filas eliminadas", async () => {
      // Arrange
      GamePlayer.destroy.mockResolvedValue(0);

      // Act
      const result = await removePlayerFromGame(99, 2);

      // Assert
      expect(result).toBe(false);
    });
  });

  describe("findPlayersByGame", () => {
    test("retorna un arreglo de objetos planos", async () => {
      // Arrange
      GamePlayer.findAll.mockResolvedValue([
        { toJSON: () => ({ id: 1, gameId: 1, userId: 2 }) },
        { toJSON: () => ({ id: 2, gameId: 1, userId: 3 }) },
      ]);

      // Act
      const result = await findPlayersByGame(1);

      // Assert: ordena por joinedAt ASC para que el turno del reparto (Req. 1)
      // sea el orden de llegada, consistente con getCurrentPlayer.
      expect(GamePlayer.findAll).toHaveBeenCalledWith({
        where: { gameId: 1 },
        order: [["joinedAt", "ASC"]],
      });
      expect(result).toEqual([
        { id: 1, gameId: 1, userId: 2 },
        { id: 2, gameId: 1, userId: 3 },
      ]);
    });
  });

  describe("findParticipation", () => {
    test("retorna un objeto plano cuando existe", async () => {
      // Arrange
      GamePlayer.findOne.mockResolvedValue({ toJSON: () => ({ id: 1, gameId: 1, userId: 2 }) });

      // Act
      const result = await findParticipation(2, 1);

      // Assert
      expect(GamePlayer.findOne).toHaveBeenCalledWith({ where: { userId: 2, gameId: 1 } });
      expect(result).toEqual({ id: 1, gameId: 1, userId: 2 });
    });

    test("retorna null cuando no existe", async () => {
      // Arrange
      GamePlayer.findOne.mockResolvedValue(null);

      // Act
      const result = await findParticipation(2, 99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("markPlayerReady", () => {
    test("retorna true cuando se actualizo al menos una fila", async () => {
      // Arrange
      GamePlayer.update.mockResolvedValue([1]);

      // Act
      const result = await markPlayerReady(1, 2);

      // Assert
      expect(GamePlayer.update).toHaveBeenCalledWith(
        { isReady: true },
        { where: { gameId: 1, userId: 2 } }
      );
      expect(result).toBe(true);
    });

    test("retorna false cuando no hay filas actualizadas", async () => {
      // Arrange
      GamePlayer.update.mockResolvedValue([0]);

      // Act
      const result = await markPlayerReady(1, 2);

      // Assert
      expect(result).toBe(false);
    });
  });

  describe("unmarkPlayerReady (H35)", () => {
    test("retorna true cuando se actualizo al menos una fila", async () => {
      // Arrange
      GamePlayer.update.mockResolvedValue([1]);

      // Act
      const result = await unmarkPlayerReady(1, 2);

      // Assert
      expect(GamePlayer.update).toHaveBeenCalledWith(
        { isReady: false },
        { where: { gameId: 1, userId: 2 } }
      );
      expect(result).toBe(true);
    });

    test("retorna false cuando no hay filas actualizadas", async () => {
      // Arrange
      GamePlayer.update.mockResolvedValue([0]);

      // Act
      const result = await unmarkPlayerReady(1, 2);

      // Assert
      expect(result).toBe(false);
    });
  });

  describe("areAllPlayersReady", () => {
    test("retorna true cuando hay jugadores y todos estan listos", async () => {
      // Arrange
      GamePlayer.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(3);

      // Act
      const result = await areAllPlayersReady(1);

      // Assert
      expect(GamePlayer.count).toHaveBeenCalledWith({ where: { gameId: 1 } });
      expect(GamePlayer.count).toHaveBeenCalledWith({ where: { gameId: 1, isReady: true } });
      expect(result).toBe(true);
    });

    test("retorna false cuando no todos estan listos", async () => {
      // Arrange
      GamePlayer.count
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1);

      // Act
      const result = await areAllPlayersReady(1);

      // Assert
      expect(result).toBe(false);
    });

    test("retorna false cuando no hay jugadores", async () => {
      // Arrange
      GamePlayer.count.mockResolvedValue(0);

      // Act
      const result = await areAllPlayersReady(1);

      // Assert
      expect(result).toBe(false);
    });
  });

  describe("countPlayersInGame", () => {
    test("retorna la cantidad de jugadores", async () => {
      // Arrange
      GamePlayer.count.mockResolvedValue(3);

      // Act
      const result = await countPlayersInGame(1);

      // Assert
      expect(GamePlayer.count).toHaveBeenCalledWith({ where: { gameId: 1 } });
      expect(result).toBe(3);
    });
  });
});
