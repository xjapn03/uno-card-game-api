import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  createPlayer: jest.fn(),
  findAllPlayers: jest.fn(),
  findPlayerById: jest.fn(),
  updatePlayerById: jest.fn(),
  deletePlayerById: jest.fn(),
}));

const {
  createPlayer,
  findAllPlayers,
  findPlayerById,
  updatePlayerById,
  deletePlayerById,
} = await import("../../../src/repositories/player.repository.js");

const { validatePlayerData } = await import("../../../src/validators/player.validator.js");
const {
  registerPlayer,
  listPlayers,
  getPlayer,
  editPlayer,
  removePlayer,
} = await import("../../../src/services/player.service.js");

describe("player.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validatePlayerData", () => {
    test("retorna valido cuando todos los datos son correctos", () => {
      // Arrange
      const playerData = { name: "Alice", age: 28, email: "alice@example.com" };

      // Act
      const result = validatePlayerData(playerData);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna error cuando el nombre esta vacio", () => {
      // Arrange
      const playerData = { name: "", age: 28, email: "alice@example.com" };

      // Act
      const result = validatePlayerData(playerData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El nombre es obligatorio.");
    });

    test("retorna error cuando falta el email", () => {
      // Arrange
      const playerData = { name: "Alice", age: 28 };

      // Act
      const result = validatePlayerData(playerData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El email es obligatorio.");
    });

    test("retorna error cuando la edad es negativa", () => {
      // Arrange
      const playerData = { name: "Alice", age: -1, email: "alice@example.com" };

      // Act
      const result = validatePlayerData(playerData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("La edad debe ser un numero positivo.");
    });

    test("acumula multiples errores cuando hay varios campos invalidos", () => {
      // Arrange
      const playerData = { name: "", age: -1 };

      // Act
      const result = validatePlayerData(playerData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });

  describe("registerPlayer", () => {
    test("retorna success con el jugador creado cuando los datos son validos", async () => {
      // Arrange
      const playerData = { name: "Alice", age: 28, email: "alice@example.com" };
      const created = { id: 1, ...playerData };
      createPlayer.mockResolvedValue(created);

      // Act
      const result = await registerPlayer(playerData);

      // Assert
      expect(createPlayer).toHaveBeenCalledWith(playerData);
      expect(result).toEqual({ success: true, data: created });
    });

    test("no llama al repositorio y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const playerData = { name: "", email: "" };

      // Act
      const result = await registerPlayer(playerData);

      // Assert
      expect(createPlayer).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe("listPlayers", () => {
    test("retorna success con la lista de jugadores", async () => {
      // Arrange
      const players = [{ id: 1, name: "Alice" }, { id: 2, name: "Bob" }];
      findAllPlayers.mockResolvedValue(players);

      // Act
      const result = await listPlayers();

      // Assert
      expect(findAllPlayers).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ success: true, data: players });
    });
  });

  describe("getPlayer", () => {
    test("retorna success con el jugador cuando existe", async () => {
      // Arrange
      const player = { id: 1, name: "Alice" };
      findPlayerById.mockResolvedValue(player);

      // Act
      const result = await getPlayer(1);

      // Assert
      expect(findPlayerById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true, data: player });
    });

    test("retorna error cuando el jugador no existe", async () => {
      // Arrange
      findPlayerById.mockResolvedValue(null);

      // Act
      const result = await getPlayer(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Jugador no encontrado.");
    });
  });

  describe("editPlayer", () => {
    test("retorna success con el jugador actualizado", async () => {
      // Arrange
      const playerData = { name: "Alice", age: 29, email: "alice@example.com" };
      const updated = { id: 1, ...playerData };
      updatePlayerById.mockResolvedValue(updated);

      // Act
      const result = await editPlayer(1, playerData);

      // Assert
      expect(updatePlayerById).toHaveBeenCalledWith(1, playerData);
      expect(result).toEqual({ success: true, data: updated });
    });

    test("no actualiza y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const playerData = { name: "", email: "" };

      // Act
      const result = await editPlayer(1, playerData);

      // Assert
      expect(updatePlayerById).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test("retorna error cuando el jugador a actualizar no existe", async () => {
      // Arrange
      updatePlayerById.mockResolvedValue(null);

      // Act
      const result = await editPlayer(99, { name: "Alice", email: "a@a.com" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Jugador no encontrado.");
    });
  });

  describe("removePlayer", () => {
    test("retorna success cuando el jugador fue eliminado", async () => {
      // Arrange
      deletePlayerById.mockResolvedValue(true);

      // Act
      const result = await removePlayer(1);

      // Assert
      expect(deletePlayerById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true });
    });

    test("retorna error cuando el jugador no existe", async () => {
      // Arrange
      deletePlayerById.mockResolvedValue(false);

      // Act
      const result = await removePlayer(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Jugador no encontrado.");
    });
  });
});
