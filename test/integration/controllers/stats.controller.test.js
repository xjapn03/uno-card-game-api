import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("jsonwebtoken", () => {
  const verify = jest.fn();
  return { __esModule: true, default: { verify }, verify };
});

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  isTokenBlacklisted: jest.fn(),
  addToBlacklist: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/stats.repository.js", () => ({
  getLeaderboard: jest.fn(),
}));

const { verify } = await import("jsonwebtoken");
const { isTokenBlacklisted } = await import(
  "../../../src/repositories/blacklisted-token.repository.js"
);
const { getLeaderboard } = await import("../../../src/repositories/stats.repository.js");
const { app } = await import("../../../src/app.js");

const validToken = "valid-token";
const validPayload = { userId: 1, username: "alice", email: "a@b.c", jti: "jti-1", exp: 9999999999 };

const leaderboardRows = [
  { userId: 1, username: "alice", gamesPlayed: 5, gamesWon: 2, totalScore: 200 },
  { userId: 2, username: "bob", gamesPlayed: 3, gamesWon: 3, totalScore: 150 },
];

describe("stats.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    verify.mockImplementation(() => validPayload);
    isTokenBlacklisted.mockResolvedValue(false);
  });

  describe("GET /api/stats/leaderboard", () => {
    test("retorna 401 sin token", async () => {
      // Act
      const response = await request(app).get("/api/stats/leaderboard");

      // Assert
      expect(response.status).toBe(401);
      expect(getLeaderboard).not.toHaveBeenCalled();
    });

    test("retorna 401 con token invalido", async () => {
      // Arrange
      verify.mockImplementation(() => {
        throw new Error("Token invalido o expirado.");
      });

      // Act
      const response = await request(app)
        .get("/api/stats/leaderboard")
        .set("Authorization", `Bearer invalid-token`);

      // Assert
      expect(response.status).toBe(401);
      expect(getLeaderboard).not.toHaveBeenCalled();
    });

    test("retorna 200 con la estructura de respuesta del leaderboard", async () => {
      // Arrange
      getLeaderboard.mockResolvedValue(leaderboardRows);

      // Act
      const response = await request(app)
        .get("/api/stats/leaderboard")
        .set("Authorization", `Bearer ${validToken}`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual(leaderboardRows);
      expect(getLeaderboard).toHaveBeenCalledTimes(1);
    });

    test("retorna 200 con lista vacia cuando no hay datos", async () => {
      // Arrange
      getLeaderboard.mockResolvedValue([]);

      // Act
      const response = await request(app)
        .get("/api/stats/leaderboard")
        .set("Authorization", `Bearer ${validToken}`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual([]);
    });

    test("retorna 500 cuando el repository falla", async () => {
      // Arrange
      getLeaderboard.mockRejectedValue(new Error("db down"));
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      // Act
      const response = await request(app)
        .get("/api/stats/leaderboard")
        .set("Authorization", `Bearer ${validToken}`);

      // Assert
      expect(response.status).toBe(500);
      expect(response.body.errors).toContain(
        "Error interno del servidor al obtener la tabla de posiciones"
      );
      consoleErrorSpy.mockRestore();
    });
  });
});
