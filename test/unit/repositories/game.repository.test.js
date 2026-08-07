import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/game.model.js", () => ({
  Game: {
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
  },
}));

const { Game } = await import("../../../src/models/game.model.js");
const { createGame, findAllGames, findGameById, updateGameById, deleteGameById } =
  await import("../../../src/repositories/game.repository.js");

describe("game.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createGame", () => {
    test("llama a Game.create y retorna un objeto plano", async () => {
      // Arrange
      const mockGame = { toJSON: () => ({ id: 1, title: "UNO" }) };
      Game.create.mockResolvedValue(mockGame);

      // Act
      const result = await createGame({ title: "UNO" });

      // Assert
      expect(Game.create).toHaveBeenCalledWith({ title: "UNO" });
      expect(result).toEqual({ id: 1, title: "UNO" });
    });
  });

  describe("findAllGames", () => {
    test("llama a Game.findAll y retorna un arreglo de objetos planos", async () => {
      // Arrange
      const mockGames = [
        { toJSON: () => ({ id: 1, title: "UNO" }) },
        { toJSON: () => ({ id: 2, title: "Uno Party" }) },
      ];
      Game.findAll.mockResolvedValue(mockGames);

      // Act
      const result = await findAllGames();

      // Assert
      expect(Game.findAll).toHaveBeenCalledTimes(1);
      expect(result).toEqual([
        { id: 1, title: "UNO" },
        { id: 2, title: "Uno Party" },
      ]);
    });

    test("retorna un arreglo vacio cuando no hay juegos", async () => {
      // Arrange
      Game.findAll.mockResolvedValue([]);

      // Act
      const result = await findAllGames();

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("findGameById", () => {
    test("llama a Game.findByPk y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockGame = { toJSON: () => ({ id: 1, title: "UNO" }) };
      Game.findByPk.mockResolvedValue(mockGame);

      // Act
      const result = await findGameById(1);

      // Assert
      expect(Game.findByPk).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, title: "UNO" });
    });

    test("retorna null cuando no existe", async () => {
      // Arrange
      Game.findByPk.mockResolvedValue(null);

      // Act
      const result = await findGameById(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("updateGameById", () => {
    test("actualiza el juego y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUpdated = { toJSON: () => ({ id: 1, title: "UNO Updated" }) };
      const mockGame = { update: jest.fn().mockResolvedValue(mockUpdated) };
      Game.findByPk.mockResolvedValue(mockGame);

      // Act
      const result = await updateGameById(1, { title: "UNO Updated" });

      // Assert
      expect(Game.findByPk).toHaveBeenCalledWith(1);
      expect(mockGame.update).toHaveBeenCalledWith({ title: "UNO Updated" });
      expect(result).toEqual({ id: 1, title: "UNO Updated" });
    });

    test("retorna null cuando el juego no existe", async () => {
      // Arrange
      Game.findByPk.mockResolvedValue(null);

      // Act
      const result = await updateGameById(99, { title: "UNO" });

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("deleteGameById", () => {
    test("elimina el juego y retorna true cuando existe", async () => {
      // Arrange
      const mockGame = { destroy: jest.fn().mockResolvedValue(undefined) };
      Game.findByPk.mockResolvedValue(mockGame);

      // Act
      const result = await deleteGameById(1);

      // Assert
      expect(Game.findByPk).toHaveBeenCalledWith(1);
      expect(mockGame.destroy).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    test("retorna false cuando el juego no existe", async () => {
      // Arrange
      Game.findByPk.mockResolvedValue(null);

      // Act
      const result = await deleteGameById(99);

      // Assert
      expect(result).toBe(false);
    });
  });
});
