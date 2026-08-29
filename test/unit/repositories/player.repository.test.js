import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/player.model.js", () => ({
  Player: {
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
  },
}));

const { Player } = await import("../../../src/models/player.model.js");
const { createPlayer, findAllPlayers, findPlayerById, findPlayersByIds, findPlayerByUserId, updatePlayerById, deletePlayerById } =
  await import("../../../src/repositories/player.repository.js");

describe("player.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createPlayer", () => {
    test("llama a Player.create y retorna un objeto plano", async () => {
      // Arrange
      const mockPlayer = { toJSON: () => ({ id: 1, name: "Alice" }) };
      Player.create.mockResolvedValue(mockPlayer);

      // Act
      const result = await createPlayer({ name: "Alice" });

      // Assert
      expect(Player.create).toHaveBeenCalledWith({ name: "Alice" });
      expect(result).toEqual({ id: 1, name: "Alice" });
    });
  });

  describe("findAllPlayers", () => {
    test("llama a Player.findAll y retorna un arreglo de objetos planos", async () => {
      // Arrange
      const mockPlayers = [
        { toJSON: () => ({ id: 1, name: "Alice" }) },
        { toJSON: () => ({ id: 2, name: "Bob" }) },
      ];
      Player.findAll.mockResolvedValue(mockPlayers);

      // Act
      const result = await findAllPlayers();

      // Assert
      expect(Player.findAll).toHaveBeenCalledTimes(1);
      expect(result).toEqual([
        { id: 1, name: "Alice" },
        { id: 2, name: "Bob" },
      ]);
    });

    test("retorna un arreglo vacio cuando no hay jugadores", async () => {
      // Arrange
      Player.findAll.mockResolvedValue([]);

      // Act
      const result = await findAllPlayers();

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("findPlayersByIds (H9: batch para /scores)", () => {
    test("llama a Player.findAll con WHERE id IN y retorna objetos planos", async () => {
      // Arrange
      const mockPlayers = [
        { toJSON: () => ({ id: 1, userId: 1, name: "Alice" }) },
        { toJSON: () => ({ id: 2, userId: 2, name: "Bob" }) },
      ];
      Player.findAll.mockResolvedValue(mockPlayers);

      // Act
      const result = await findPlayersByIds([1, 2]);

      // Assert
      expect(Player.findAll).toHaveBeenCalledWith({ where: { id: [1, 2] } });
      expect(result).toEqual([
        { id: 1, userId: 1, name: "Alice" },
        { id: 2, userId: 2, name: "Bob" },
      ]);
    });

    test("retorna [] sin tocar la BD cuando ids viene vacio", async () => {
      // Act
      const result = await findPlayersByIds([]);

      // Assert
      expect(Player.findAll).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    test("retorna [] sin tocar la BD cuando ids es null", async () => {
      // Act
      const result = await findPlayersByIds(null);

      // Assert
      expect(Player.findAll).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });

  describe("findPlayerById", () => {
    test("llama a Player.findByPk y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockPlayer = { toJSON: () => ({ id: 1, name: "Alice" }) };
      Player.findByPk.mockResolvedValue(mockPlayer);

      // Act
      const result = await findPlayerById(1);

      // Assert
      expect(Player.findByPk).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, name: "Alice" });
    });

    test("retorna null cuando no existe", async () => {
      // Arrange
      Player.findByPk.mockResolvedValue(null);

      // Act
      const result = await findPlayerById(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("findPlayerByUserId", () => {
    test("llama a Player.findOne y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockPlayer = { toJSON: () => ({ id: 1, name: "Alice", userId: 5 }) };
      Player.findOne.mockResolvedValue(mockPlayer);

      // Act
      const result = await findPlayerByUserId(5);

      // Assert
      expect(Player.findOne).toHaveBeenCalledWith({ where: { userId: 5 } });
      expect(result).toEqual({ id: 1, name: "Alice", userId: 5 });
    });

    test("retorna null cuando el usuario no tiene player", async () => {
      // Arrange
      Player.findOne.mockResolvedValue(null);

      // Act
      const result = await findPlayerByUserId(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("updatePlayerById", () => {
    test("actualiza el jugador y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUpdated = { toJSON: () => ({ id: 1, name: "Alice Updated" }) };
      const mockPlayer = { update: jest.fn().mockResolvedValue(mockUpdated) };
      Player.findByPk.mockResolvedValue(mockPlayer);

      // Act
      const result = await updatePlayerById(1, { name: "Alice Updated" });

      // Assert
      expect(Player.findByPk).toHaveBeenCalledWith(1);
      expect(mockPlayer.update).toHaveBeenCalledWith({ name: "Alice Updated" });
      expect(result).toEqual({ id: 1, name: "Alice Updated" });
    });

    test("retorna null cuando el jugador no existe", async () => {
      // Arrange
      Player.findByPk.mockResolvedValue(null);

      // Act
      const result = await updatePlayerById(99, { name: "Alice" });

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("deletePlayerById", () => {
    test("elimina el jugador y retorna true cuando existe", async () => {
      // Arrange
      const mockPlayer = { destroy: jest.fn().mockResolvedValue(undefined) };
      Player.findByPk.mockResolvedValue(mockPlayer);

      // Act
      const result = await deletePlayerById(1);

      // Assert
      expect(Player.findByPk).toHaveBeenCalledWith(1);
      expect(mockPlayer.destroy).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    test("retorna false cuando el jugador no existe", async () => {
      // Arrange
      Player.findByPk.mockResolvedValue(null);

      // Act
      const result = await deletePlayerById(99);

      // Assert
      expect(result).toBe(false);
    });
  });
});
