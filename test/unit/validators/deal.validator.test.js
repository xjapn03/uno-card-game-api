import { validateDealRequest } from "../../../src/validators/deal.validator.js";

// Validador puro del reparto de cartas (Req. 1).
// Solo valida FORMA (los datos de entrada del reparto). No hace I/O ni
// toca la BD: esa es la regla dura de la arquitectura (validator = caja negra).
// Las reglas que dependen del ESTADO (juego no activo, mazo insuficiente)
// viven en el service, porque necesitan datos que solo se obtienen con I/O.
describe("deal.validator", () => {
  describe("validateDealRequest", () => {
    test("retorna valido cuando hay jugadores y cardsPerPlayer correctos", () => {
      // Arrange
      const request = { players: ["Player1", "Player2", "Player3"], cardsPerPlayer: 7 };

      // Act
      const result = validateDealRequest(request);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna error cuando la lista de jugadores esta vacia", () => {
      // Arrange
      const request = { players: [], cardsPerPlayer: 7 };

      // Act
      const result = validateDealRequest(request);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("Debe haber al menos un jugador para repartir.");
    });

    test("retorna error cuando cardsPerPlayer es 0", () => {
      // Arrange
      const request = { players: ["P1"], cardsPerPlayer: 0 };

      // Act
      const result = validateDealRequest(request);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("cardsPerPlayer debe ser un entero mayor a 0.");
    });

    test("retorna error cuando cardsPerPlayer es negativo", () => {
      // Arrange
      const request = { players: ["P1"], cardsPerPlayer: -3 };

      // Act
      const result = validateDealRequest(request);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("cardsPerPlayer debe ser un entero mayor a 0.");
    });

    test("retorna error cuando cardsPerPlayer no es un entero", () => {
      // Arrange
      const request = { players: ["P1"], cardsPerPlayer: 2.5 };

      // Act
      const result = validateDealRequest(request);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("cardsPerPlayer debe ser un entero mayor a 0.");
    });
  });
});
