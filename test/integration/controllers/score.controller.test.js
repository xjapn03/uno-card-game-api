import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/score.service.js", () => ({
  registerScore: jest.fn(),
  listScores: jest.fn(),
  getScore: jest.fn(),
  editScore: jest.fn(),
  removeScore: jest.fn(),
}));

const { registerScore, listScores, getScore, editScore, removeScore } =
  await import("../../../src/services/score.service.js");
const { app } = await import("../../../src/app.js");

describe("scores.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/scores", () => {
    test("retorna 201 y el score creado cuando los datos son validos", async () => {
      // Arrange
      registerScore.mockResolvedValue({
        success: true,
        data: { id: 1, playerId: 1, gameId: 1, score: 200 },
      });

      // Act
      const response = await request(app)
        .post("/api/scores")
        .send({ playerId: 1, gameId: 1, score: 200 });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 1, playerId: 1, gameId: 1, score: 200 });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      registerScore.mockResolvedValue({
        success: false,
        errors: ["El score debe ser un numero entero positivo."],
      });

      // Act
      const response = await request(app).post("/api/scores").send({ score: -5 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El score debe ser un numero entero positivo.");
    });

    test("retorna 400 cuando el playerId no existe (foreign key violation)", async () => {
      // Arrange
      registerScore.mockResolvedValue({
        success: false,
        errors: ["El jugador especificado (playerId) no existe."],
      });

      // Act
      const response = await request(app)
        .post("/api/scores")
        .send({ playerId: 99, gameId: 1, score: 200 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El jugador especificado (playerId) no existe.");
    });

    test("retorna 400 cuando el gameId no existe (foreign key violation)", async () => {
      // Arrange
      registerScore.mockResolvedValue({
        success: false,
        errors: ["El juego especificado (gameId) no existe."],
      });

      // Act
      const response = await request(app)
        .post("/api/scores")
        .send({ playerId: 1, gameId: 99, score: 200 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El juego especificado (gameId) no existe.");
    });
  });

  describe("GET /api/scores", () => {
    test("retorna 200 con la lista de scores", async () => {
      // Arrange
      listScores.mockResolvedValue({
        success: true,
        data: [
          { id: 1, playerId: 1, gameId: 1, score: 200 },
          { id: 2, playerId: 2, gameId: 1, score: 150 },
        ],
      });

      // Act
      const response = await request(app).get("/api/scores");

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
    });
  });

  describe("GET /api/scores/:id", () => {
    test("retorna 200 con el score cuando existe", async () => {
      // Arrange
      getScore.mockResolvedValue({ success: true, data: { id: 1, playerId: 1, gameId: 1, score: 200 } });

      // Act
      const response = await request(app).get("/api/scores/1");

      // Assert
      expect(getScore).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, playerId: 1, gameId: 1, score: 200 });
    });

    test("retorna 404 cuando el score no existe", async () => {
      // Arrange
      getScore.mockResolvedValue({ success: false, errors: ["Score no encontrado."] });

      // Act
      const response = await request(app).get("/api/scores/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Score no encontrado.");
    });
  });

  describe("PUT /api/scores/:id", () => {
    test("retorna 200 con el score actualizado", async () => {
      // Arrange
      editScore.mockResolvedValue({
        success: true,
        data: { id: 1, playerId: 1, gameId: 1, score: 250 },
      });

      // Act
      const response = await request(app).put("/api/scores/1").send({ score: 250 });

      // Assert
      expect(editScore).toHaveBeenCalledWith("1", { score: 250 });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, playerId: 1, gameId: 1, score: 250 });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editScore.mockResolvedValue({ success: false, errors: ["El score debe ser un numero entero positivo."] });

      // Act
      const response = await request(app).put("/api/scores/1").send({ score: -5 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El score debe ser un numero entero positivo.");
    });

    test("retorna 404 cuando el score no existe", async () => {
      // Arrange
      editScore.mockResolvedValue({ success: false, errors: ["Score no encontrado."] });

      // Act
      const response = await request(app).put("/api/scores/99").send({ score: 250 });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Score no encontrado.");
    });
  });

  describe("DELETE /api/scores/:id", () => {
    test("retorna 204 cuando el score fue eliminado", async () => {
      // Arrange
      removeScore.mockResolvedValue({ success: true });

      // Act
      const response = await request(app).delete("/api/scores/1");

      // Assert
      expect(removeScore).toHaveBeenCalledWith("1");
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando el score no existe", async () => {
      // Arrange
      removeScore.mockResolvedValue({ success: false, errors: ["Score no encontrado."] });

      // Act
      const response = await request(app).delete("/api/scores/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Score no encontrado.");
    });
  });
});
