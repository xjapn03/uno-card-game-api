import { isCardPlayable } from "../../../src/validators/card-play.validator.js";

// Validador puro de la regla UNO "esta carta se puede jugar?" (Req. 2).
// Regla: coincide si comparten COLOR, NUMERO o SIMBOLO, o si la carta es
// comodin (wild). No hace I/O: recibe las dos cartas y devuelve boolean.
describe("card-play.validator (funcion pura)", () => {
  describe("isCardPlayable", () => {
    test("valida por color coincidente", () => {
      // Arrange
      const card = { color: "red", value: "5" };
      const topCard = { color: "red", value: "7" };

      // Act / Assert
      expect(isCardPlayable(card, topCard)).toBe(true);
    });

    test("valida por numero coincidente", () => {
      // Arrange
      const card = { color: "blue", value: "5" };
      const topCard = { color: "red", value: "5" };

      // Act / Assert
      expect(isCardPlayable(card, topCard)).toBe(true);
    });

    test("valida por simbolo coincidente (skip con skip)", () => {
      // Arrange
      const card = { color: "green", value: "skip" };
      const topCard = { color: "yellow", value: "skip" };

      // Act / Assert
      expect(isCardPlayable(card, topCard)).toBe(true);
    });

    test("comodin wild siempre es jugable", () => {
      // Arrange / Act / Assert
      expect(isCardPlayable({ color: "wild", value: "wild" }, { color: "red", value: "5" })).toBe(true);
      expect(isCardPlayable({ color: "wild", value: "wild4" }, { color: "blue", value: "7" })).toBe(true);
    });

    test("rechaza cuando no coincide ni color ni valor", () => {
      // Arrange
      const card = { color: "green", value: "3" };
      const topCard = { color: "red", value: "8" };

      // Act / Assert
      expect(isCardPlayable(card, topCard)).toBe(false);
    });

    test("cualquier carta es jugable sobre un comodin en la pila (no se eligio color)", () => {
      // Arrange: el comodin en la pila no fija un color en este alcance
      const topCard = { color: "wild", value: "wild4" };

      // Act / Assert: cualquier carta (no comodin) puede jugarse
      expect(isCardPlayable({ color: "blue", value: "draw2" }, topCard)).toBe(true);
      expect(isCardPlayable({ color: "green", value: "7" }, topCard)).toBe(true);
      expect(isCardPlayable({ color: "wild", value: "wild" }, topCard)).toBe(true);
    });

    test("sobre un comodin CON color activo obliga a ese color (o comodin)", () => {
      // Arrange
      const topCard = { color: "wild", value: "wild" };
      const activeColor = "red";

      // Act / Assert
      expect(isCardPlayable({ color: "red", value: "5" }, topCard, activeColor)).toBe(true);
      expect(isCardPlayable({ color: "wild", value: "wild4" }, topCard, activeColor)).toBe(true);
      expect(isCardPlayable({ color: "blue", value: "7" }, topCard, activeColor)).toBe(false);
    });

    test("sin color activo sobre un comodin, cualquier carta es jugable (backward compat)", () => {
      // Arrange
      const topCard = { color: "wild", value: "wild" };

      // Act / Assert
      expect(isCardPlayable({ color: "blue", value: "7" }, topCard, null)).toBe(true);
    });

    test("es jugable cuando no hay carta superior (primer turno)", () => {
      // Arrange / Act / Assert
      expect(isCardPlayable({ color: "red", value: "3" }, null)).toBe(true);
    });
  });
});
