import { getLeaderboard } from "../repositories/stats.repository.js";

export const getLeaderboardController = async (req, res) => {
  try {
    const leaderboard = await getLeaderboard();
    return res.status(200).json(leaderboard);
  } catch (error) {
    console.error("Error fetching leaderboard:", error);
    return res.status(500).json({
      success: false,
      errors: ["Error interno del servidor al obtener la tabla de posiciones"],
    });
  }
};
