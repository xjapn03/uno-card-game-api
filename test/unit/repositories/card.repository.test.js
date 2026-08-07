import { jest } from "@jest/globals";
import { ForeignKeyConstraintError } from "sequelize";

jest.unstable_mockModule("../../../src/models/card.model.js", () => ({
  Card: {
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
  },
}));

const { Card } = await import("../../../src/models/card.model.js");
const { createCard, findAllCards, findCardById, findLatestCardByGame, updateCardById, deleteCardById } =
  await import("../../../src/repositories/card.repository.js");

const createForeignKeyError = () => {
  const error = new Error("insert or update on table cards violates foreign key constraint");
  Object.setPrototypeOf(error, ForeignKeyConstraintError.prototype);
  return error;
};

describe("card.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createCard", () => {
    test("llama a Card.create y retorna un objeto plano", async () => {
      // Arrange
      const cardData = { color: "blue", value: "3", gameId: 1 };
      const mockCard = { toJSON: () => ({ id: 1, ...cardData }) };
      Card.create.mockResolvedValue(mockCard);

      // Act
      const result = await createCard(cardData);

      // Assert
      expect(Card.create).toHaveBeenCalledWith(cardData);
      expect(result).toEqual({ id: 1, color: "blue", value: "3", gameId: 1 });
    });

    test("lanza ForeignKeyViolationError cuando Card.create viola la constraint de gameId", async () => {
      // Arrange
      Card.create.mockRejectedValue(createForeignKeyError());

      // Act
      const promise = createCard({ color: "blue", value: "3", gameId: 999 });

      // Assert
      await expect(promise).rejects.toThrow("El juego especificado (gameId) no existe.");
    });
  });

  describe("findAllCards", () => {
    test("llama a Card.findAll y retorna un arreglo de objetos planos", async () => {
      // Arrange
      const mockCards = [
        { toJSON: () => ({ id: 1, color: "red", value: "1", gameId: 1 }) },
        { toJSON: () => ({ id: 2, color: "blue", value: "Skip", gameId: 1 }) },
      ];
      Card.findAll.mockResolvedValue(mockCards);

      // Act
      const result = await findAllCards();

      // Assert
      expect(Card.findAll).toHaveBeenCalledTimes(1);
      expect(result).toEqual([
        { id: 1, color: "red", value: "1", gameId: 1 },
        { id: 2, color: "blue", value: "Skip", gameId: 1 },
      ]);
    });

    test("retorna un arreglo vacio cuando no hay cartas", async () => {
      // Arrange
      Card.findAll.mockResolvedValue([]);

      // Act
      const result = await findAllCards();

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe("findLatestCardByGame", () => {
    test("llama a Card.findOne ordenado por id DESC y retorna un objeto plano", async () => {
      // Arrange
      Card.findOne.mockResolvedValue({ toJSON: () => ({ id: 8, color: "green", value: "+2", gameId: 2 }) });

      // Act
      const result = await findLatestCardByGame(2);

      // Assert
      expect(Card.findOne).toHaveBeenCalledWith({
        where: { gameId: 2 },
        order: [["id", "DESC"]],
      });
      expect(result).toEqual({ id: 8, color: "green", value: "+2", gameId: 2 });
    });

    test("retorna null cuando el juego no tiene cartas", async () => {
      // Arrange
      Card.findOne.mockResolvedValue(null);

      // Act
      const result = await findLatestCardByGame(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("findCardById", () => {
    test("llama a Card.findByPk y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockCard = { toJSON: () => ({ id: 1, color: "blue", value: "3", gameId: 1 }) };
      Card.findByPk.mockResolvedValue(mockCard);

      // Act
      const result = await findCardById(1);

      // Assert
      expect(Card.findByPk).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, color: "blue", value: "3", gameId: 1 });
    });

    test("retorna null cuando no existe", async () => {
      // Arrange
      Card.findByPk.mockResolvedValue(null);

      // Act
      const result = await findCardById(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("updateCardById", () => {
    test("actualiza la carta y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUpdated = { toJSON: () => ({ id: 1, color: "green", value: "3", gameId: 1 }) };
      const mockCard = { update: jest.fn().mockResolvedValue(mockUpdated) };
      Card.findByPk.mockResolvedValue(mockCard);

      // Act
      const result = await updateCardById(1, { color: "green" });

      // Assert
      expect(Card.findByPk).toHaveBeenCalledWith(1);
      expect(mockCard.update).toHaveBeenCalledWith({ color: "green" });
      expect(result).toEqual({ id: 1, color: "green", value: "3", gameId: 1 });
    });

    test("lanza ForeignKeyViolationError cuando card.update viola la constraint de gameId", async () => {
      // Arrange
      const mockCard = { update: jest.fn().mockRejectedValue(createForeignKeyError()) };
      Card.findByPk.mockResolvedValue(mockCard);

      // Act
      const promise = updateCardById(1, { gameId: 999 });

      // Assert
      await expect(promise).rejects.toThrow("El juego especificado (gameId) no existe.");
    });

    test("retorna null cuando la carta no existe", async () => {
      // Arrange
      Card.findByPk.mockResolvedValue(null);

      // Act
      const result = await updateCardById(99, { color: "green" });

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("deleteCardById", () => {
    test("elimina la carta y retorna true cuando existe", async () => {
      // Arrange
      const mockCard = { destroy: jest.fn().mockResolvedValue(undefined) };
      Card.findByPk.mockResolvedValue(mockCard);

      // Act
      const result = await deleteCardById(1);

      // Assert
      expect(Card.findByPk).toHaveBeenCalledWith(1);
      expect(mockCard.destroy).toHaveBeenCalledTimes(1);
      expect(result).toBe(true);
    });

    test("retorna false cuando la carta no existe", async () => {
      // Arrange
      Card.findByPk.mockResolvedValue(null);

      // Act
      const result = await deleteCardById(99);

      // Assert
      expect(result).toBe(false);
    });
  });
});
