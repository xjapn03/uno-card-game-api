import { QueryTypes } from "sequelize";
import { sequelize } from "../config/database.js";

/**
 * Obtiene la tabla de posiciones (leaderboard) agregando datos historicos:
 * - Partidas jugadas: cuenta las participaciones en game_players
 * - Victorias: cuenta los registros en scores (1 score = 1 victoria)
 * - Puntaje total: suma los puntos en scores
 */
export const getLeaderboard = async () => {
  const query = `
    SELECT 
      u.id AS user_id,
      u.username,
      COUNT(DISTINCT gp."gameId") AS games_played,
      COUNT(DISTINCT s.id) AS games_won,
      COALESCE(SUM(s.score), 0) AS total_score
    FROM users u
    JOIN game_players gp ON gp."userId" = u.id
    LEFT JOIN players p ON p."userId" = u.id
    LEFT JOIN scores s ON s."playerId" = p.id
    GROUP BY u.id, u.username
    ORDER BY total_score DESC, games_won DESC, games_played ASC
    LIMIT 10;
  `;

  const results = await sequelize.query(query, {
    type: QueryTypes.SELECT,
  });

  return results.map(row => ({
    userId: row.user_id,
    username: row.username,
    gamesPlayed: Number(row.games_played),
    gamesWon: Number(row.games_won),
    totalScore: Number(row.total_score),
  }));
};
