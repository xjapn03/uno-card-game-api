import { jest } from "@jest/globals";
import { ForeignKeyConstraintError } from "sequelize";

jest.unstable_mockModule("../../../src/models/score.model.js", () => ({
  Score: {
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
  },
}));

const { Score } = await import("../../../src/models/score.model.js");
const { createScore, findAllScores, findScoresByGame, findScoreById, updateScoreById, deleteScoreById } =
  await import("../../../src/repositories/score.repository.js");

const createForeignKeyError = (index) => {
  const error = new Error("insert or update on table scores violates foreign key constraint");
  error.index = index;
  Object.setPrototypeOf(error, ForeignKeyConstraintError.prototype);
  return error;
};

describe("score.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createScore", () => {
    test("llama a Score.create y retorna un objeto plano", async () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 200 };
      const mockScore = { toJSON: () => ({ id: 1, ...scoreData }) };
      Score.create.mockResolvedValue(mockScore);

      // Act
      const result = await createScore(scoreData);

      // Assert
      expect(Score.create).toHaveBeenCalledWith(scoreData);
      expect(result).toEqual({ id: 1, playerId: 1, gameId: 1, score: 200 });
    });

    test("lanza ForeignKeyViolationError de playerId cuando se viola scores_playerId_fkey", async () => {
      // Arrange
      Score.create.mockRejectedValue(createForeignKeyError("scores_playerId_fkey"));

      // Act
      const promise = createScore({ playerId: 99, gameId: 1, score: 200 });

      // Assert
      await expect(promise).rejects.toThrow(
        "El jugador especificado (playerId) no existe."
      );
    });

    test("lanza ForeignKeyViolationError de gameId cuando se viola scores_gameId_fkey", async () => {
      // Arrange
      Score.create.mockRejectedValue(createForeignKeyError("scores_gameId_fkey"));

      // Act
      const promise = createScore({ playerId: 1, gameId: 99, score: 200 });

      // Assert
      await expect(promise).rejects.toThrow(
        "El juego especificado (gameId) no existe."
      );
    });
  });

  describe("findAllScores", () => {
    test("llama a Score.findAll y retorna un arreglo de objetos planos", async () => {
      // Arrange
      const mockScores = [
        { toJSON: () => ({ id: 1, playerId: 1, gameId: 1, score: 200 }) },
        { toJSON: () => ({ id: 2, playerId: 2, gameId: 1, score: 150 }) },
      ];
      Score.findAll.mockResolvedValue(mockScores);

      // Act
      const result = await findAllScores();

      // Assert
      expect(Score.findAll).toHaveBeenCalledTimes(1);
      expect(result).toEqual([
        { id: 1, playerId: 1, gameId: 1, score: 200 },
        { id: 2, playerId: 2, gameId: 1, score: 150 },
      ]);
    });

    test("retorna un arreglo vacio cuando no hay scores", async () => {
      // Arrange
      Score.findAll.mockResolvedValue([]);

      // Act
      const result = await findAllScores();

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("findScoresByGame", () => {
    test("llama a Score.findAll filtrando por gameId y retorna objetos planos", async () => {
      // Arrange
      Score.findAll.mockResolvedValue([
        { toJSON: () => ({ id: 1, playerId: 1, gameId: 2, score: 120 }) },
        { toJSON: () => ({ id: 2, playerId: 2, gameId: 2, score: 80 }) },
      ]);

      // Act
      const result = await findScoresByGame(2);

      // Assert
      expect(Score.findAll).toHaveBeenCalledWith({ where: { gameId: 2 } });
      expect(result).toEqual([
        { id: 1, playerId: 1, gameId: 2, score: 120 },
        { id: 2, playerId: 2, gameId: 2, score: 80 },
      ]);
    });

    test("retorna un arreglo vacio cuando el juego no tiene scores", async () => {
      // Arrange
      Score.findAll.mockResolvedValue([]);

      // Act
      const result = await findScoresByGame(99);

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("findScoreById", () => {
    test("llama a Score.findByPk y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockScore = { toJSON: () => ({ id: 1, playerId: 1, gameId: 1, score: 200 }) };
      Score.findByPk.mockResolvedValue(mockScore);

      // Act
      const result = await findScoreById(1);

      // Assert
      expect(Score.findByPk).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, playerId: 1, gameId: 1, score: 200 });
    });

    test("retorna null cuando no existe", async () => {
      // Arrange
      Score.findByPk.mockResolvedValue(null);

      // Act
      const result = await findScoreById(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("updateScoreById", () => {
    test("actualiza el score y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUpdated = { toJSON: () => ({ id: 1, playerId: 1, gameId: 1, score: 250 }) };
      const mockScore = { update: jest.fn().mockResolvedValue(mockUpdated) };
      Score.findByPk.mockResolvedValue(mockScore);

      // Act
      const result = await updateScoreById(1, { score: 250 });

      // Assert
      expect(Score.findByPk).toHaveBeenCalledWith(1);
      expect(mockScore.update).toHaveBeenCalledWith({ score: 250 });
      expect(result).toEqual({ id: 1, playerId: 1, gameId: 1, score: 250 });
    });

    test("lanza ForeignKeyViolationError cuando el update viola una constraint", async () => {
      // Arrange
      const mockScore = { update: jest.fn().mockRejectedValue(createForeignKeyError("scores_playerId_fkey")) };
      Score.findByPk.mockResolvedValue(mockScore);

      // Act
      const promise = updateScoreById(1, { playerId: 99 });

      // Assert
      await expect(promise).rejects.toThrow(
        "El jugador especificado (playerId) no existe."
      );
    });

    test("retorna null cuando el score no existe", async () => {
      // Arrange
      Score.findByPk.mockResolvedValue(null);

      // Act
      const result = await updateScoreById(99, { score: 250 });

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("deleteScoreById", () => {
    test("elimina el score y retorna true cuando existe", async () => {
      // Arrange
      const mockScore = { destroy: jest.fn().mockResolvedValue(undefined) };
      Score.findByPk.mockResolvedValue(mockScore);

      // Act
      const result = await deleteScoreById(1);

      // Assert
      expect(Score.findByPk).toHaveBeenCalledWith(1);
      expect(mockScore.destroy).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    test("retorna false cuando el score no existe", async () => {
      // Arrange
      Score.findByPk.mockResolvedValue(null);

      // Act
      const result = await deleteScoreById(99);

      // Assert
      expect(result).toBe(false);
    });
  });
});
