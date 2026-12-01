import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/score.service.js", () => ({
  registerScore: jest.fn(),
  listScores: jest.fn(),
  getScore: jest.fn(),
  editScore: jest.fn(),
  removeScore: jest.fn(),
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
const { registerScore, listScores, getScore, editScore, removeScore } =
  await import("../../../src/services/score.service.js");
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

describe("scores.controller (integracion)", () => {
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
      const response = await request(app).get("/api/scores");

      // Assert
      expect(response.status).toBe(401);
      expect(listScores).not.toHaveBeenCalled();
    });

    test("retorna 401 con token invalido", async () => {
      // Arrange
      verify.mockImplementation(() => {
        throw new Error("Token invalido o expirado.");
      });

      // Act
      const response = await request(app)
        .get("/api/scores")
        .set("Authorization", "Bearer bad-token");

      // Assert
      expect(response.status).toBe(401);
    });

    test("retorna 403 al intentar modificar un score ajeno", async () => {
      // Arrange
      editScore.mockResolvedValue({
        success: false,
        statusCode: 403,
        errors: ["No puedes modificar un score ajeno."],
      });

      // Act
      const response = await authRequest(app).put("/api/scores/1").send({ score: 999 });

      // Assert
      expect(response.status).toBe(403);
      expect(response.body.errors).toContain("No puedes modificar un score ajeno.");
    });

    test("retorna 403 al intentar eliminar un score ajeno", async () => {
      // Arrange
      removeScore.mockResolvedValue({
        success: false,
        statusCode: 403,
        errors: ["No puedes modificar un score ajeno."],
      });

      // Act
      const response = await authRequest(app).delete("/api/scores/1");

      // Assert
      expect(response.status).toBe(403);
    });
  });

  describe("POST /api/scores", () => {
    test("rechaza la creacion de scores por el cliente (solo el servidor registra scores)", async () => {
      // Act: un cliente autenticado intenta fabricar una victoria.
      const response = await authRequest(app)
        .post("/api/scores")
        .send({ playerId: 1, gameId: 1, score: 999999 });

      // Assert
      expect(response.status).toBe(403);
      expect(response.body.errors).toContain(
        "Los scores solo los registra el servidor al finalizar una partida."
      );
      expect(registerScore).not.toHaveBeenCalled();
    });

    test("rechaza incluso con datos invalidos (sin pasar al service)", async () => {
      // Act
      const response = await authRequest(app).post("/api/scores").send({ score: -5 });

      // Assert
      expect(response.status).toBe(403);
      expect(registerScore).not.toHaveBeenCalled();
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
      const response = await authRequest(app).get("/api/scores");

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
      const response = await authRequest(app).get("/api/scores/1");

      // Assert
      expect(getScore).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, playerId: 1, gameId: 1, score: 200 });
    });

    test("retorna 404 cuando el score no existe", async () => {
      // Arrange
      getScore.mockResolvedValue({ success: false, errors: ["Score no encontrado."] });

      // Act
      const response = await authRequest(app).get("/api/scores/99");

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
      const response = await authRequest(app).put("/api/scores/1").send({ score: 250 });

      // Assert
      expect(editScore).toHaveBeenCalledWith("1", { score: 250 }, 1);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, playerId: 1, gameId: 1, score: 250 });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editScore.mockResolvedValue({ success: false, errors: ["El score debe ser un numero entero positivo."] });

      // Act
      const response = await authRequest(app).put("/api/scores/1").send({ score: -5 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El score debe ser un numero entero positivo.");
    });

    test("retorna 404 cuando el score no existe", async () => {
      // Arrange
      editScore.mockResolvedValue({ success: false, errors: ["Score no encontrado."] });

      // Act
      const response = await authRequest(app).put("/api/scores/99").send({ score: 250 });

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
      const response = await authRequest(app).delete("/api/scores/1");

      // Assert
      expect(removeScore).toHaveBeenCalledWith("1", 1);
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando el score no existe", async () => {
      // Arrange
      removeScore.mockResolvedValue({ success: false, errors: ["Score no encontrado."] });

      // Act
      const response = await authRequest(app).delete("/api/scores/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Score no encontrado.");
    });
  });
});
