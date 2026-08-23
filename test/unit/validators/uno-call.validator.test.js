import { validateUnoChallenge } from "../../../src/validators/uno-call.validator.js";

// Validador puro del payload del desafio de UNO (Req. 5).
// Solo valida FORMA (que challengedUserId sea un entero positivo).
// Las reglas de negocio (tiene 1 carta, no dijo UNO) dependen del estado
// y viven en el service.
describe("uno-call.validator (funcion pura)", () => {
  describe("validateUnoChallenge", () => {
    test("retorna valido cuando challengedUserId es un entero positivo", () => {
      // Arrange
      const payload = { challengedUserId: 2 };

      // Act
      const result = validateUnoChallenge(payload);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna error cuando challengedUserId falta", () => {
      // Arrange
      const payload = {};

      // Act
      const result = validateUnoChallenge(payload);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El id del jugador desafiado es obligatorio.");
    });

    test("retorna error cuando challengedUserId no es un entero", () => {
      // Arrange
      const payload = { challengedUserId: "abc" };

      // Act
      const result = validateUnoChallenge(payload);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El id del jugador desafiado es obligatorio.");
    });

    test("retorna error cuando challengedUserId es 0 o negativo", () => {
      // Arrange
      const payload = { challengedUserId: 0 };

      // Act
      const result = validateUnoChallenge(payload);

      // Assert
      expect(result.isValid).toBe(false);
    });
  });
});
