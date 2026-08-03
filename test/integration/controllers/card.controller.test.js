import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/card.service.js", () => ({
  registerCard: jest.fn(),
  listCards: jest.fn(),
  getCard: jest.fn(),
  editCard: jest.fn(),
  removeCard: jest.fn(),
}));

const { registerCard, listCards, getCard, editCard, removeCard } =
  await import("../../../src/services/card.service.js");
const { app } = await import("../../../src/app.js");

describe("cards.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/cards", () => {
    test("retorna 201 y la carta creada cuando los datos son validos", async () => {
      // Arrange
      registerCard.mockResolvedValue({
        success: true,
        data: { id: 1, color: "blue", value: "3", gameId: 1 },
      });

      // Act
      const response = await request(app)
        .post("/api/cards")
        .send({ color: "blue", value: "3", gameId: 1 });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 1, color: "blue", value: "3", gameId: 1 });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      registerCard.mockResolvedValue({
        success: false,
        errors: ["El color debe ser red, yellow, green, blue o wild."],
      });

      // Act
      const response = await request(app).post("/api/cards").send({ color: "purple" });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El color debe ser red, yellow, green, blue o wild.");
    });

    test("retorna 400 cuando el gameId no existe (foreign key violation)", async () => {
      // Arrange
      registerCard.mockResolvedValue({
        success: false,
        errors: ["El juego especificado (gameId) no existe."],
      });

      // Act
      const response = await request(app)
        .post("/api/cards")
        .send({ color: "blue", value: "3", gameId: 999 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El juego especificado (gameId) no existe.");
    });
  });

  describe("GET /api/cards", () => {
    test("retorna 200 con la lista de cartas", async () => {
      // Arrange
      listCards.mockResolvedValue({
        success: true,
        data: [
          { id: 1, color: "red", value: "1", gameId: 1 },
          { id: 2, color: "blue", value: "Skip", gameId: 1 },
        ],
      });

      // Act
      const response = await request(app).get("/api/cards");

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
    });
  });

  describe("GET /api/cards/:id", () => {
    test("retorna 200 con la carta cuando existe", async () => {
      // Arrange
      getCard.mockResolvedValue({ success: true, data: { id: 1, color: "blue", value: "3", gameId: 1 } });

      // Act
      const response = await request(app).get("/api/cards/1");

      // Assert
      expect(getCard).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, color: "blue", value: "3", gameId: 1 });
    });

    test("retorna 404 cuando la carta no existe", async () => {
      // Arrange
      getCard.mockResolvedValue({ success: false, errors: ["Carta no encontrada."] });

      // Act
      const response = await request(app).get("/api/cards/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Carta no encontrada.");
    });
  });

  describe("PUT /api/cards/:id", () => {
    test("retorna 200 con la carta actualizada", async () => {
      // Arrange
      editCard.mockResolvedValue({
        success: true,
        data: { id: 1, color: "green", value: "3", gameId: 1 },
      });

      // Act
      const response = await request(app).put("/api/cards/1").send({ color: "green" });

      // Assert
      expect(editCard).toHaveBeenCalledWith("1", { color: "green" });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, color: "green", value: "3", gameId: 1 });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editCard.mockResolvedValue({ success: false, errors: ["El valor de la carta es obligatorio."] });

      // Act
      const response = await request(app).put("/api/cards/1").send({ color: "green" });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El valor de la carta es obligatorio.");
    });

    test("retorna 404 cuando la carta no existe", async () => {
      // Arrange
      editCard.mockResolvedValue({ success: false, errors: ["Carta no encontrada."] });

      // Act
      const response = await request(app).put("/api/cards/99").send({ color: "green", value: "3", gameId: 1 });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Carta no encontrada.");
    });
  });

  describe("DELETE /api/cards/:id", () => {
    test("retorna 204 cuando la carta fue eliminada", async () => {
      // Arrange
      removeCard.mockResolvedValue({ success: true });

      // Act
      const response = await request(app).delete("/api/cards/1");

      // Assert
      expect(removeCard).toHaveBeenCalledWith("1");
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando la carta no existe", async () => {
      // Arrange
      removeCard.mockResolvedValue({ success: false, errors: ["Carta no encontrada."] });

      // Act
      const response = await request(app).delete("/api/cards/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Carta no encontrada.");
    });
  });
});
