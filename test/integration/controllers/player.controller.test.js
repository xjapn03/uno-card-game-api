import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/player.service.js", () => ({
  registerPlayer: jest.fn(),
  listPlayers: jest.fn(),
  getPlayer: jest.fn(),
  editPlayer: jest.fn(),
  removePlayer: jest.fn(),
}));

const { registerPlayer, listPlayers, getPlayer, editPlayer, removePlayer } =
  await import("../../../src/services/player.service.js");
const { app } = await import("../../../src/app.js");

describe("players.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/players", () => {
    test("retorna 201 y el jugador creado cuando los datos son validos", async () => {
      // Arrange
      registerPlayer.mockResolvedValue({
        success: true,
        data: { id: 1, name: "Alice", age: 28, email: "alice@example.com" },
      });

      // Act
      const response = await request(app)
        .post("/api/players")
        .send({ name: "Alice", age: 28, email: "alice@example.com" });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ id: 1, name: "Alice", age: 28, email: "alice@example.com" });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      registerPlayer.mockResolvedValue({
        success: false,
        errors: ["El nombre es obligatorio."],
      });

      // Act
      const response = await request(app).post("/api/players").send({});

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El nombre es obligatorio.");
    });
  });

  describe("GET /api/players", () => {
    test("retorna 200 con la lista de jugadores", async () => {
      // Arrange
      listPlayers.mockResolvedValue({
        success: true,
        data: [{ id: 1, name: "Alice" }, { id: 2, name: "Bob" }],
      });

      // Act
      const response = await request(app).get("/api/players");

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
    });
  });

  describe("GET /api/players/:id", () => {
    test("retorna 200 con el jugador cuando existe", async () => {
      // Arrange
      getPlayer.mockResolvedValue({ success: true, data: { id: 1, name: "Alice" } });

      // Act
      const response = await request(app).get("/api/players/1");

      // Assert
      expect(getPlayer).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, name: "Alice" });
    });

    test("retorna 404 cuando el jugador no existe", async () => {
      // Arrange
      getPlayer.mockResolvedValue({ success: false, errors: ["Jugador no encontrado."] });

      // Act
      const response = await request(app).get("/api/players/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Jugador no encontrado.");
    });
  });

  describe("PUT /api/players/:id", () => {
    test("retorna 200 con el jugador actualizado", async () => {
      // Arrange
      editPlayer.mockResolvedValue({
        success: true,
        data: { id: 1, name: "Alice Updated" },
      });

      // Act
      const response = await request(app)
        .put("/api/players/1")
        .send({ name: "Alice Updated" });

      // Assert
      expect(editPlayer).toHaveBeenCalledWith("1", { name: "Alice Updated" });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, name: "Alice Updated" });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editPlayer.mockResolvedValue({ success: false, errors: ["El email es obligatorio."] });

      // Act
      const response = await request(app).put("/api/players/1").send({ name: "Alice" });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El email es obligatorio.");
    });

    test("retorna 404 cuando el jugador no existe", async () => {
      // Arrange
      editPlayer.mockResolvedValue({ success: false, errors: ["Jugador no encontrado."] });

      // Act
      const response = await request(app)
        .put("/api/players/99")
        .send({ name: "Alice" });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Jugador no encontrado.");
    });
  });

  describe("DELETE /api/players/:id", () => {
    test("retorna 204 cuando el jugador fue eliminado", async () => {
      // Arrange
      removePlayer.mockResolvedValue({ success: true });

      // Act
      const response = await request(app).delete("/api/players/1");

      // Assert
      expect(removePlayer).toHaveBeenCalledWith("1");
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando el jugador no existe", async () => {
      // Arrange
      removePlayer.mockResolvedValue({ success: false, errors: ["Jugador no encontrado."] });

      // Act
      const response = await request(app).delete("/api/players/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Jugador no encontrado.");
    });
  });
});
