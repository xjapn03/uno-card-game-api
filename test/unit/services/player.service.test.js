import { validatePlayerData } from "../../../src/services/player.service.js";

describe("player.service", () => {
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
});