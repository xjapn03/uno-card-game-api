import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  createGame: jest.fn(),
  findAllGames: jest.fn(),
  findGameById: jest.fn(),
  updateGameById: jest.fn(),
  deleteGameById: jest.fn(),
}));

const {
  createGame,
  findAllGames,
  findGameById,
  updateGameById,
  deleteGameById,
} = await import("../../../src/repositories/game.repository.js");

const { validateGameData } = await import("../../../src/validators/game.validator.js");
const {
  registerGame,
  listGames,
  getGame,
  editGame,
  removeGame,
} = await import("../../../src/services/game.service.js");

describe("game.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateGameData", () => {
    test("retorna valido cuando todos los datos son correctos", () => {
      // Arrange
      const gameData = { title: "UNO", status: "active", maxPlayers: 4 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna valido cuando solo se envia el titulo (usa defaults)", () => {
      // Arrange
      const gameData = { title: "UNO" };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna error cuando el titulo esta vacio", () => {
      // Arrange
      const gameData = { title: "", status: "active", maxPlayers: 4 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El titulo es obligatorio.");
    });

    test("retorna error cuando falta el titulo", () => {
      // Arrange
      const gameData = { status: "active", maxPlayers: 4 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El titulo es obligatorio.");
    });

    test("retorna error cuando el status no es valido", () => {
      // Arrange
      const gameData = { title: "UNO", status: "paused", maxPlayers: 4 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El estado debe ser waiting, active o finished.");
    });

    test("retorna error cuando maxPlayers es negativo", () => {
      // Arrange
      const gameData = { title: "UNO", status: "active", maxPlayers: -1 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(
        "El numero maximo de jugadores debe ser un entero positivo."
      );
    });

    test("retorna error cuando maxPlayers no es entero", () => {
      // Arrange
      const gameData = { title: "UNO", status: "active", maxPlayers: 4.5 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain(
        "El numero maximo de jugadores debe ser un entero positivo."
      );
    });

    test("acumula multiples errores cuando hay varios campos invalidos", () => {
      // Arrange
      const gameData = { title: "", status: "paused", maxPlayers: 0 };

      // Act
      const result = validateGameData(gameData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });

  describe("registerGame", () => {
    test("retorna success con el juego creado cuando los datos son validos", async () => {
      // Arrange
      const gameData = { title: "UNO", status: "active", maxPlayers: 4 };
      const created = { id: 1, ...gameData };
      createGame.mockResolvedValue(created);

      // Act
      const result = await registerGame(gameData);

      // Assert
      expect(createGame).toHaveBeenCalledWith(gameData);
      expect(result).toEqual({ success: true, data: created });
    });

    test("no llama al repositorio y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const gameData = { title: "" };

      // Act
      const result = await registerGame(gameData);

      // Assert
      expect(createGame).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe("listGames", () => {
    test("retorna success con la lista de juegos", async () => {
      // Arrange
      const games = [{ id: 1, title: "UNO" }, { id: 2, title: "Uno Party" }];
      findAllGames.mockResolvedValue(games);

      // Act
      const result = await listGames();

      // Assert
      expect(findAllGames).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ success: true, data: games });
    });
  });

  describe("getGame", () => {
    test("retorna success con el juego cuando existe", async () => {
      // Arrange
      const game = { id: 1, title: "UNO" };
      findGameById.mockResolvedValue(game);

      // Act
      const result = await getGame(1);

      // Assert
      expect(findGameById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true, data: game });
    });

    test("retorna error cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await getGame(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Juego no encontrado.");
    });
  });

  describe("editGame", () => {
    test("retorna success con el juego actualizado", async () => {
      // Arrange
      const gameData = { title: "UNO Updated", status: "active", maxPlayers: 6 };
      const updated = { id: 1, ...gameData };
      updateGameById.mockResolvedValue(updated);

      // Act
      const result = await editGame(1, gameData);

      // Assert
      expect(updateGameById).toHaveBeenCalledWith(1, gameData);
      expect(result).toEqual({ success: true, data: updated });
    });

    test("no actualiza y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const gameData = { title: "", status: "paused" };

      // Act
      const result = await editGame(1, gameData);

      // Assert
      expect(updateGameById).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test("retorna error cuando el juego a actualizar no existe", async () => {
      // Arrange
      updateGameById.mockResolvedValue(null);

      // Act
      const result = await editGame(99, { title: "UNO" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Juego no encontrado.");
    });
  });

  describe("removeGame", () => {
    test("retorna success cuando el juego fue eliminado", async () => {
      // Arrange
      deleteGameById.mockResolvedValue(true);

      // Act
      const result = await removeGame(1);

      // Assert
      expect(deleteGameById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true });
    });

    test("retorna error cuando el juego no existe", async () => {
      // Arrange
      deleteGameById.mockResolvedValue(false);

      // Act
      const result = await removeGame(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Juego no encontrado.");
    });
  });
});
