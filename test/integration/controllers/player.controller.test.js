import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/player.service.js", () => ({
  registerPlayer: jest.fn(),
  listPlayers: jest.fn(),
  getPlayer: jest.fn(),
  editPlayer: jest.fn(),
  removePlayer: jest.fn(),
}));

jest.unstable_mockModule("jsonwebtoken", () => {
  const verify = jest.fn();
  return { __esModule: true, default: { verify }, verify };
});

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  isTokenBlacklisted: jest.fn(),
  addToBlacklist: jest.fn(),
}));

const { verify } = await import("jsonwebtoken");
const { isTokenBlacklisted } = await import(
  "../../../src/repositories/blacklisted-token.repository.js"
);
const { registerPlayer, listPlayers, getPlayer, editPlayer, removePlayer } =
  await import("../../../src/services/player.service.js");
const { app } = await import("../../../src/app.js");

// H23: devuelve un request de supertest que inyecta el Bearer token valido
// (userId 1) en cada peticion. `request(app)` no expone .set (solo el Test
// tras .get/.post/...), por eso se envuelve con un Proxy.
const authRequest = (app) =>
  new Proxy(request(app), {
    get(target, prop) {
      const value = target[prop];
      if (typeof value !== "function") return value;
      return (...args) => value.apply(target, args).set("Authorization", "Bearer valid-token");
    },
  });

describe("players.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    verify.mockImplementation(() => ({
      userId: 1,
      username: "alice",
      email: "a@b.c",
      jti: "jti-1",
      exp: 9999999999,
    }));
    isTokenBlacklisted.mockResolvedValue(false);
  });

  describe("autenticacion y autorizacion (H23)", () => {
    test("retorna 401 sin token", async () => {
      // Act
      const response = await request(app).get("/api/players");

      // Assert
      expect(response.status).toBe(401);
      expect(listPlayers).not.toHaveBeenCalled();
    });

    test("retorna 401 con token invalido", async () => {
      // Arrange
      verify.mockImplementation(() => {
        throw new Error("Token invalido o expirado.");
      });

      // Act
      const response = await request(app)
        .get("/api/players")
        .set("Authorization", "Bearer bad-token");

      // Assert
      expect(response.status).toBe(401);
    });

    test("retorna 403 al intentar crear el perfil de otro usuario", async () => {
      // Arrange
      registerPlayer.mockResolvedValue({
        success: false,
        statusCode: 403,
        errors: ["No puedes crear un perfil de jugador para otro usuario."],
      });

      // Act: el token es del usuario 1; el body pide userId 2.
      const response = await authRequest(app)
        .post("/api/players")
        .send({ name: "Bob", email: "bob@example.com", userId: 2 });

      // Assert
      expect(response.status).toBe(403);
      expect(response.body.errors).toContain(
        "No puedes crear un perfil de jugador para otro usuario."
      );
    });
  });

  describe("POST /api/players", () => {
    test("retorna 201 y el jugador creado cuando los datos son validos", async () => {
      // Arrange
      registerPlayer.mockResolvedValue({
        success: true,
        data: { id: 1, name: "Alice", age: 28, email: "alice@example.com" },
      });

      // Act
      const response = await authRequest(app)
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
      const response = await authRequest(app).post("/api/players").send({});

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
      const response = await authRequest(app).get("/api/players");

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
      const response = await authRequest(app).get("/api/players/1");

      // Assert
      expect(getPlayer).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, name: "Alice" });
    });

    test("retorna 404 cuando el jugador no existe", async () => {
      // Arrange
      getPlayer.mockResolvedValue({ success: false, errors: ["Jugador no encontrado."] });

      // Act
      const response = await authRequest(app).get("/api/players/99");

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
      const response = await authRequest(app)
        .put("/api/players/1")
        .send({ name: "Alice Updated" });

      // Assert
      expect(editPlayer).toHaveBeenCalledWith("1", { name: "Alice Updated" }, 1);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, name: "Alice Updated" });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editPlayer.mockResolvedValue({ success: false, errors: ["El email es obligatorio."] });

      // Act
      const response = await authRequest(app).put("/api/players/1").send({ name: "Alice" });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El email es obligatorio.");
    });

    test("retorna 404 cuando el jugador no existe", async () => {
      // Arrange
      editPlayer.mockResolvedValue({ success: false, errors: ["Jugador no encontrado."] });

      // Act
      const response = await authRequest(app)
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
      const response = await authRequest(app).delete("/api/players/1");

      // Assert
      expect(removePlayer).toHaveBeenCalledWith("1", 1);
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando el jugador no existe", async () => {
      // Arrange
      removePlayer.mockResolvedValue({ success: false, errors: ["Jugador no encontrado."] });

      // Act
      const response = await authRequest(app).delete("/api/players/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Jugador no encontrado.");
    });
  });
});
