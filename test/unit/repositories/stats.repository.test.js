import { jest } from "@jest/globals";
import { QueryTypes } from "sequelize";

jest.unstable_mockModule("../../../src/config/database.js", () => ({
  sequelize: { query: jest.fn() },
}));

const { sequelize } = await import("../../../src/config/database.js");
const { getLeaderboard } = await import("../../../src/repositories/stats.repository.js");

describe("stats.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("getLeaderboard", () => {
    test("retorna lista vacia cuando no hay registros", async () => {
      // Arrange
      sequelize.query.mockResolvedValue([]);

      // Act
      const result = await getLeaderboard();

      // Assert
      expect(result).toEqual([]);
      expect(sequelize.query).toHaveBeenCalledWith(expect.any(String), {
        type: QueryTypes.SELECT,
      });
    });

    test("mapea filas a camelCase y convierte numeros", async () => {
      // Arrange
      sequelize.query.mockResolvedValue([
        {
          user_id: 1,
          username: "alice",
          games_played: "10",
          games_won: "4",
          total_score: "320",
        },
      ]);

      // Act
      const result = await getLeaderboard();

      // Assert
      expect(result).toEqual([
        { userId: 1, username: "alice", gamesPlayed: 10, gamesWon: 4, totalScore: 320 },
      ]);
    });

    test("mantiene el orden del ranking (total_score DESC, games_won DESC, games_played ASC)", async () => {
      // Arrange: el orden lo impone el SQL (ORDER BY); el mapper preserva filas.
      sequelize.query.mockResolvedValue([
        { user_id: 1, username: "alice", games_played: 5, games_won: 2, total_score: 200 },
        { user_id: 2, username: "bob", games_played: 3, games_won: 3, total_score: 150 },
      ]);

      // Act
      const result = await getLeaderboard();

      // Assert: el SQL ordena por puntos, luego victorias, luego menos partidas.
      const queryText = sequelize.query.mock.calls[0][0];
      expect(queryText).toContain("ORDER BY total_score DESC, games_won DESC, games_played ASC");
      // El mapper respeta el orden que devuelve la BD.
      expect(result[0].username).toBe("alice");
      expect(result[1].username).toBe("bob");
    });

    test("resuelve empate con mas victorias primero (SQL: games_won DESC tras total_score DESC)", async () => {
      // Arrange
      sequelize.query.mockResolvedValue([
        { user_id: 1, username: "alice", games_played: 8, games_won: 1, total_score: 100 },
        { user_id: 2, username: "bob", games_played: 4, games_won: 2, total_score: 100 },
      ]);

      // Act
      const result = await getLeaderboard();

      // Assert: el desempate por victorias vive en el SQL, no en el mapper.
      const queryText = sequelize.query.mock.calls[0][0];
      expect(queryText).toContain("total_score DESC, games_won DESC");
      expect(result).toHaveLength(2);
    });

    test("limita el resultado a 10 entradas", async () => {
      // Arrange
      const rows = Array.from({ length: 12 }, (_, i) => ({
        user_id: i + 1,
        username: `player${i + 1}`,
        games_played: 1,
        games_won: 0,
        total_score: 10,
      }));
      sequelize.query.mockResolvedValue(rows);

      // Act
      const result = await getLeaderboard();

      // Assert
      expect(result).toHaveLength(12); // el LIMIT lo impone el SQL, no el mapper
      const queryText = sequelize.query.mock.calls[0][0];
      expect(queryText).toContain("LIMIT 10");
    });

    test("jugador sin scores recibe 0 en total_score (COALESCE)", async () => {
      // Arrange
      sequelize.query.mockResolvedValue([
        { user_id: 3, username: "carlos", games_played: 1, games_won: 0, total_score: null },
      ]);

      // Act
      const result = await getLeaderboard();

      // Assert
      expect(result[0].totalScore).toBe(0);
      const queryText = sequelize.query.mock.calls[0][0];
      expect(queryText).toContain("COALESCE(SUM(s.score), 0)");
    });

    test("propaga errores de la base de datos", async () => {
      // Arrange
      sequelize.query.mockRejectedValue(new Error("connection refused"));

      // Act / Assert
      await expect(getLeaderboard()).rejects.toThrow("connection refused");
    });
  });
});
