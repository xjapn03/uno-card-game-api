import { jest } from "@jest/globals";
import { ForeignKeyViolationError } from "../../../src/errors/index.js";

jest.unstable_mockModule("../../../src/repositories/card.repository.js", () => ({
  createCard: jest.fn(),
  findAllCards: jest.fn(),
  findCardById: jest.fn(),
  updateCardById: jest.fn(),
  deleteCardById: jest.fn(),
}));

const {
  createCard,
  findAllCards,
  findCardById,
  updateCardById,
  deleteCardById,
} = await import("../../../src/repositories/card.repository.js");

const { validateCardData } = await import("../../../src/validators/card.validator.js");
const {
  registerCard,
  listCards,
  getCard,
  editCard,
  removeCard,
} = await import("../../../src/services/card.service.js");

describe("card.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateCardData", () => {
    test("retorna valido cuando todos los datos son correctos", () => {
      // Arrange
      const cardData = { color: "blue", value: "3", gameId: 1 };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna valido para cada color permitido", () => {
      // Arrange
      const colors = ["red", "yellow", "green", "blue", "wild"];

      // Act
      const results = colors.map((color) => validateCardData({ color, value: "3", gameId: 1 }));

      // Assert
      results.forEach((result) => expect(result.isValid).toBe(true));
    });

    test("retorna error cuando el color no es valido", () => {
      // Arrange
      const cardData = { color: "purple", value: "3", gameId: 1 };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El color debe ser red, yellow, green, blue o wild.");
    });

    test("retorna error cuando falta el color", () => {
      // Arrange
      const cardData = { value: "3", gameId: 1 };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El color debe ser red, yellow, green, blue o wild.");
    });

    test("retorna error cuando el valor esta vacio", () => {
      // Arrange
      const cardData = { color: "blue", value: "", gameId: 1 };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El valor de la carta es obligatorio.");
    });

    test("retorna error cuando falta el valor", () => {
      // Arrange
      const cardData = { color: "blue", gameId: 1 };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El valor de la carta es obligatorio.");
    });

    test("retorna error cuando falta gameId", () => {
      // Arrange
      const cardData = { color: "blue", value: "3" };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("La carta debe pertenecer a un juego (gameId es obligatorio).");
    });

    test("acumula multiples errores cuando hay varios campos invalidos", () => {
      // Arrange
      const cardData = { color: "purple", value: "" };

      // Act
      const result = validateCardData(cardData);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });

  describe("registerCard", () => {
    test("retorna success con la carta creada cuando los datos son validos", async () => {
      // Arrange
      const cardData = { color: "blue", value: "3", gameId: 1 };
      const created = { id: 1, ...cardData };
      createCard.mockResolvedValue(created);

      // Act
      const result = await registerCard(cardData);

      // Assert
      expect(createCard).toHaveBeenCalledWith(cardData);
      expect(result).toEqual({ success: true, data: created });
    });

    test("no llama al repositorio y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const cardData = { color: "purple", value: "" };

      // Act
      const result = await registerCard(cardData);

      // Assert
      expect(createCard).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test("retorna errors cuando el repositorio lanza ForeignKeyViolationError", async () => {
      // Arrange
      const cardData = { color: "blue", value: "3", gameId: 999 };
      createCard.mockRejectedValue(
        new ForeignKeyViolationError("El juego especificado (gameId) no existe.")
      );

      // Act
      const result = await registerCard(cardData);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El juego especificado (gameId) no existe.");
    });
  });

  describe("listCards", () => {
    test("retorna success con la lista de cartas", async () => {
      // Arrange
      const cards = [
        { id: 1, color: "red", value: "1", gameId: 1 },
        { id: 2, color: "blue", value: "Skip", gameId: 1 },
      ];
      findAllCards.mockResolvedValue(cards);

      // Act
      const result = await listCards();

      // Assert
      expect(findAllCards).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ success: true, data: cards });
    });
  });

  describe("getCard", () => {
    test("retorna success con la carta cuando existe", async () => {
      // Arrange
      const card = { id: 1, color: "blue", value: "3", gameId: 1 };
      findCardById.mockResolvedValue(card);

      // Act
      const result = await getCard(1);

      // Assert
      expect(findCardById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true, data: card });
    });

    test("retorna error cuando la carta no existe", async () => {
      // Arrange
      findCardById.mockResolvedValue(null);

      // Act
      const result = await getCard(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Carta no encontrada.");
    });
  });

  describe("editCard", () => {
    test("retorna success con la carta actualizada", async () => {
      // Arrange
      const cardData = { color: "green", value: "3", gameId: 1 };
      const updated = { id: 1, ...cardData };
      updateCardById.mockResolvedValue(updated);

      // Act
      const result = await editCard(1, cardData);

      // Assert
      expect(updateCardById).toHaveBeenCalledWith(1, cardData);
      expect(result).toEqual({ success: true, data: updated });
    });

    test("no actualiza y retorna errors cuando la validacion falla", async () => {
      // Arrange
      const cardData = { color: "purple", value: "" };

      // Act
      const result = await editCard(1, cardData);

      // Assert
      expect(updateCardById).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    test("retorna error cuando la carta a actualizar no existe", async () => {
      // Arrange
      updateCardById.mockResolvedValue(null);

      // Act
      const result = await editCard(99, { color: "blue", value: "3", gameId: 1 });

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Carta no encontrada.");
    });

    test("retorna errors cuando el repositorio lanza ForeignKeyViolationError al actualizar", async () => {
      // Arrange
      const cardData = { color: "blue", value: "3", gameId: 999 };
      updateCardById.mockRejectedValue(
        new ForeignKeyViolationError("El juego especificado (gameId) no existe.")
      );

      // Act
      const result = await editCard(1, cardData);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El juego especificado (gameId) no existe.");
    });
  });

  describe("removeCard", () => {
    test("retorna success cuando la carta fue eliminada", async () => {
      // Arrange
      deleteCardById.mockResolvedValue(true);

      // Act
      const result = await removeCard(1);

      // Assert
      expect(deleteCardById).toHaveBeenCalledWith(1);
      expect(result).toEqual({ success: true });
    });

    test("retorna error cuando la carta no existe", async () => {
      // Arrange
      deleteCardById.mockResolvedValue(false);

      // Act
      const result = await removeCard(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Carta no encontrada.");
    });
  });
});
