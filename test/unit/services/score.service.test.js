import { jest } from "@jest/globals";
import { ForeignKeyViolationError } from "../../../src/errors/index.js";

jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  createScore: jest.fn(),
  findAllScores: jest.fn(),
  findScoreById: jest.fn(),
  updateScoreById: jest.fn(),
  deleteScoreById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  findPlayerById: jest.fn(),
}));

const {
  createScore,
  findAllScores,
  findScoreById,
  updateScoreById,
  deleteScoreById,
} = await import("../../../src/repositories/score.repository.js");
const { findPlayerById } = await import("../../../src/repositories/player.repository.js");

const { validateScoreData } = await import("../../../src/validators/score.validator.js");
const {
  registerScore,
  listScores,
  getScore,
  editScore,
  removeScore,
} = await import("../../../src/services/score.service.js");

describe("score.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateScoreData", () => {
    test("retorna valido cuando todos los datos son correctos", () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 200 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna valido cuando el score es cero", () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 0 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(true);
    });

    test("retorna error cuando el score es negativo", () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: -10 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El score debe ser un numero entero positivo.");
    });

    test("retorna error cuando el score no es entero", () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 200.5 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El score debe ser un numero entero positivo.");
    });

    test("retorna error cuando falta el score", () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El score debe ser un numero entero positivo.");
    });

    test("retorna error cuando falta playerId", () => {
      // Arrange
      const scoreData = { gameId: 1, score: 200 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(
        "El score debe estar asociado a un jugador (playerId es obligatorio)."
      );
    });

    test("retorna error cuando falta gameId", () => {
      // Arrange
      const scoreData = { playerId: 1, score: 200 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(
        "El score debe estar asociado a un juego (gameId es obligatorio)."
      );
    });

    test("acumula multiples errores cuando hay varios campos invalidos", () => {
      // Arrange
      const scoreData = { score: -5 };

      // Act
      const result = validateScoreData(scoreData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });

  describe("registerScore", () => {
    test("retorna success con el score creado cuando los datos son validos", async () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 200 };
      const created = { id: 1, ...scoreData };
      createScore.mockResolvedValue(created);

      // Act
      const result = await registerScore(scoreData);

      // Assert
      expect(createScore).toHaveBeenCalledWith(scoreData);
      expect(result).toEqual({ success: true, data: created });
    });

    test("no llama al repositorio y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const scoreData = { score: -5 };

      // Act
      const result = await registerScore(scoreData);

      // Assert
      expect(createScore).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test("retorna errors cuando el repositorio lanza ForeignKeyViolationError de playerId", async () => {
      // Arrange
      const scoreData = { playerId: 99, gameId: 1, score: 200 };
      createScore.mockRejectedValue(
        new ForeignKeyViolationError("El jugador especificado (playerId) no existe.")
      );

      // Act
      const result = await registerScore(scoreData);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El jugador especificado (playerId) no existe.");
    });

    test("retorna errors cuando el repositorio lanza ForeignKeyViolationError de gameId", async () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 99, score: 200 };
      createScore.mockRejectedValue(
        new ForeignKeyViolationError("El juego especificado (gameId) no existe.")
      );

      // Act
      const result = await registerScore(scoreData);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El juego especificado (gameId) no existe.");
    });
  });

  describe("listScores", () => {
    test("retorna success con la lista de scores", async () => {
      // Arrange
      const scores = [
        { id: 1, playerId: 1, gameId: 1, score: 200 },
        { id: 2, playerId: 2, gameId: 1, score: 150 },
      ];
      findAllScores.mockResolvedValue(scores);

      // Act
      const result = await listScores();

      // Assert
      expect(findAllScores).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ success: true, data: scores });
    });
  });

  describe("getScore", () => {
    test("retorna success con el score cuando existe", async () => {
      // Arrange
      const score = { id: 1, playerId: 1, gameId: 1, score: 200 };
      findScoreById.mockResolvedValue(score);

      // Act
      const result = await getScore(1);

      // Assert
      expect(findScoreById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true, data: score });
    });

    test("retorna error cuando el score no existe", async () => {
      // Arrange
      findScoreById.mockResolvedValue(null);

      // Act
      const result = await getScore(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Score no encontrado.");
    });
  });

  describe("editScore", () => {
    test("retorna success con el score actualizado cuando el usuario es dueno", async () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 250 };
      const updated = { id: 1, ...scoreData };
      findScoreById.mockResolvedValue({ id: 1, playerId: 1, gameId: 1, score: 200 });
      findPlayerById.mockResolvedValue({ id: 1, userId: 7 });
      updateScoreById.mockResolvedValue(updated);

      // Act
      const result = await editScore(1, scoreData, 7);

      // Assert
      expect(updateScoreById).toHaveBeenCalledWith(1, scoreData);
      expect(result).toEqual({ success: true, data: updated });
    });

    test("no actualiza y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const scoreData = { score: -5 };

      // Act
      const result = await editScore(1, scoreData, 7);

      // Assert
      expect(updateScoreById).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test("retorna error cuando el score a actualizar no existe", async () => {
      // Arrange
      findScoreById.mockResolvedValue(null);

      // Act
      const result = await editScore(99, { playerId: 1, gameId: 1, score: 250 }, 7);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Score no encontrado.");
    });

    test("retorna 403 cuando el score pertenece a otro usuario", async () => {
      // Arrange
      findScoreById.mockResolvedValue({ id: 1, playerId: 1, gameId: 1, score: 200 });
      findPlayerById.mockResolvedValue({ id: 1, userId: 7 });

      // Act: el usuario 8 intenta editar el score del usuario 7.
      const result = await editScore(1, { playerId: 1, gameId: 1, score: 999 }, 8);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(403);
      expect(result.errors).toContain("No puedes modificar un score ajeno.");
      expect(updateScoreById).not.toHaveBeenCalled();
    });

    test("retorna errors cuando el update lanza ForeignKeyViolationError", async () => {
      // Arrange
      const scoreData = { playerId: 1, gameId: 1, score: 250 };
      findScoreById.mockResolvedValue({ id: 1, playerId: 1, gameId: 1, score: 200 });
      findPlayerById.mockResolvedValue({ id: 1, userId: 7 });
      updateScoreById.mockRejectedValue(
        new ForeignKeyViolationError("El jugador especificado (playerId) no existe.")
      );

      // Act
      const result = await editScore(1, scoreData, 7);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El jugador especificado (playerId) no existe.");
    });
  });

  describe("removeScore", () => {
    test("retorna success cuando el usuario es dueno y el score fue eliminado", async () => {
      // Arrange
      findScoreById.mockResolvedValue({ id: 1, playerId: 1, gameId: 1, score: 200 });
      findPlayerById.mockResolvedValue({ id: 1, userId: 7 });
      deleteScoreById.mockResolvedValue(true);

      // Act
      const result = await removeScore(1, 7);

      // Assert
      expect(deleteScoreById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true });
    });

    test("retorna error cuando el score no existe", async () => {
      // Arrange
      findScoreById.mockResolvedValue(null);

      // Act
      const result = await removeScore(99, 7);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Score no encontrado.");
    });

    test("retorna 403 cuando el score pertenece a otro usuario", async () => {
      // Arrange
      findScoreById.mockResolvedValue({ id: 1, playerId: 1, gameId: 1, score: 200 });
      findPlayerById.mockResolvedValue({ id: 1, userId: 7 });

      // Act
      const result = await removeScore(1, 8);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(403);
      expect(deleteScoreById).not.toHaveBeenCalled();
    });
  });
});
