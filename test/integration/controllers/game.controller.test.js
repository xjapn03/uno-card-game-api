import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/game.service.js", () => ({
  registerGame: jest.fn(),
  listGames: jest.fn(),
  getGame: jest.fn(),
  editGame: jest.fn(),
  removeGame: jest.fn(),
}));

const { registerGame, listGames, getGame, editGame, removeGame } =
  await import("../../../src/services/game.service.js");
const { app } = await import("../../../src/app.js");

describe("games.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/games", () => {
    test("retorna 201 y el juego creado cuando los datos son validos", async () => {
      // Arrange
      registerGame.mockResolvedValue({
        success: true,
        data: { id: 1, title: "UNO", status: "active", maxPlayers: 4 },
      });

      // Act
      const response = await request(app)
        .post("/api/games")
        .send({ title: "UNO", status: "active", maxPlayers: 4 });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 1, title: "UNO", status: "active", maxPlayers: 4 });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      registerGame.mockResolvedValue({
        success: false,
        errors: ["El titulo es obligatorio."],
      });

      // Act
      const response = await request(app).post("/api/games").send({});

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El titulo es obligatorio.");
    });
  });

  describe("GET /api/games", () => {
    test("retorna 200 con la lista de juegos", async () => {
      // Arrange
      listGames.mockResolvedValue({
        success: true,
        data: [{ id: 1, title: "UNO" }, { id: 2, title: "Uno Party" }],
      });

      // Act
      const response = await request(app).get("/api/games");

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
    });
  });

  describe("GET /api/games/:id", () => {
    test("retorna 200 con el juego cuando existe", async () => {
      // Arrange
      getGame.mockResolvedValue({ success: true, data: { id: 1, title: "UNO" } });

      // Act
      const response = await request(app).get("/api/games/1");

      // Assert
      expect(getGame).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, title: "UNO" });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getGame.mockResolvedValue({ success: false, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Juego no encontrado.");
    });
  });

  describe("PUT /api/games/:id", () => {
    test("retorna 200 con el juego actualizado", async () => {
      // Arrange
      editGame.mockResolvedValue({
        success: true,
        data: { id: 1, title: "UNO Updated", status: "active", maxPlayers: 6 },
      });

      // Act
      const response = await request(app)
        .put("/api/games/1")
        .send({ title: "UNO Updated", status: "active", maxPlayers: 6 });

      // Assert
      expect(editGame).toHaveBeenCalledWith("1", {
        title: "UNO Updated",
        status: "active",
        maxPlayers: 6,
      });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: 1,
        title: "UNO Updated",
        status: "active",
        maxPlayers: 6,
      });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editGame.mockResolvedValue({ success: false, errors: ["El titulo es obligatorio."] });

      // Act
      const response = await request(app).put("/api/games/1").send({ title: "" });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El titulo es obligatorio.");
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      editGame.mockResolvedValue({ success: false, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).put("/api/games/99").send({ title: "UNO" });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Juego no encontrado.");
    });
  });

  describe("DELETE /api/games/:id", () => {
    test("retorna 204 cuando el juego fue eliminado", async () => {
      // Arrange
      removeGame.mockResolvedValue({ success: true });

      // Act
      const response = await request(app).delete("/api/games/1");

      // Assert
      expect(removeGame).toHaveBeenCalledWith("1");
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      removeGame.mockResolvedValue({ success: false, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).delete("/api/games/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Juego no encontrado.");
    });
  });
});
