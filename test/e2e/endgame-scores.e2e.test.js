// ============================================================================
// FLUJO 5 — Estado de partida, fin de juego y persistencia de scores
// ----------------------------------------------------------------------------
// Escenario de negocio: durante la partida se consulta estado, historial y
// puntajes; al finalizar, el ganador se registra en la BD y el leaderboard
// lo refleja.
//
// Endpoints cubiertos:
//   GET  /api/games/:id/state          (200 | 404)
//   GET  /api/games/:id/players        (200 | 404)
//   GET  /api/games/:id/current-player (200 | 404)
//   GET  /api/games/:id/top-card       (200 | 404)
//   GET  /api/games/:id/scores         (200 | 404)
//   GET  /api/games/:id/history        (200 | 404)
//   GET  /api/games/:id/hand           (200 | 401)
//   GET  /api/stats/leaderboard        (200 | 401)
//   GET  /api/scores                   (200 | 401)
//
// Efectos secundarios: el score del ganador queda persistido en PostgreSQL;
// el leaderboard lo incluye y el historial registra cada jugada.
// ============================================================================

import {
  apiFetch,
  expectStatus,
  createAuthenticatedUser,
  setupGame,
  readState,
  readHand,
  getPlayers,
  getCurrentPlayer,
  getTopCard,
  getScores,
  getHistory,
  getLeaderboard,
  getAllScores,
  playUntilGameOver,
  deckFrom,
  buildDealDeck,
} from "./helpers.js";

describe("Flujo 5 — Estado de partida, fin de juego y persistencia de scores", () => {
  test("consultas de estado devuelven 200 y datos coherentes", async () => {
    const manoP1 = deckFrom(["red:1", "red:2", "red:3", "red:4", "red:5", "red:6", "red:7"]);
    const manoP2 = deckFrom(["green:1", "green:2", "green:3", "green:4", "green:5", "green:6", "green:7"]);
    const deck = buildDealDeck(2, 7, [manoP1, manoP2], { color: "blue", value: "0" });
    const { gameId, players } = await setupGame({ playerCount: 2, cardsPerPlayer: 7, deck });

    const state = await readState(gameId);
    expect(state).toHaveProperty("current_player");
    expect(state).toHaveProperty("direction");
    expect(state).toHaveProperty("players");
    expect(state).toHaveProperty("top_card");
    expect(state).toHaveProperty("deck_remaining");

    expectStatus(await getPlayers(gameId), 200);
    expectStatus(await getCurrentPlayer(gameId), 200);
    expectStatus(await getTopCard(gameId), 200);
    expectStatus(await getScores(gameId), 200);
    expectStatus(await getHistory(gameId), 200);
  });

  test("la mano privada requiere autenticacion: 401 sin token", async () => {
    const { gameId } = await setupGame({
      playerCount: 2,
      cardsPerPlayer: 1,
      deck: buildDealDeck(2, 1, [deckFrom(["red:1"]), deckFrom(["green:2"])], { color: "blue", value: "0" }),
    });
    const response = await apiFetch("/api/games/" + gameId + "/hand");
    expectStatus(response, 401);
  });

  test("la mano privada con token propio devuelve cartas del jugador", async () => {
    const { gameId, players } = await setupGame({ playerCount: 2, cardsPerPlayer: 3 });
    for (const player of players) {
      const hand = await readHand(gameId, player.token);
      expect(Array.isArray(hand)).toBe(true);
      expect(hand.length).toBe(3);
    }
  });

  test("partida completa hasta el final: alguien gana y el score se persiste", async () => {
    const manoP1 = deckFrom(["red:1", "red:2", "red:3", "red:4"]);
    const manoP2 = deckFrom(["green:5", "green:6", "green:7", "green:8"]);
    const deck = buildDealDeck(2, 4, [manoP1, manoP2], { color: "red", value: "9" });
    const { gameId, players } = await setupGame({ playerCount: 2, cardsPerPlayer: 4, deck });
    const p1 = players[0];

    const result = await playUntilGameOver(gameId, players);

    expect(result.winnerUsername).not.toBeNull();
    expect(typeof result.winnerUsername).toBe("string");
    expect(result.turns).toBeGreaterThan(0);
    expect(result.turns).toBeLessThan(50);

    // El leaderboard y el listado de scores responden 200.
    const allScores = await getAllScores(p1.token);
    expectStatus(allScores, 200);
    expect(Array.isArray(allScores.body)).toBe(true);
    expect(allScores.body.length).toBeGreaterThanOrEqual(1);

    const leaderboard = await getLeaderboard(p1.token);
    expectStatus(leaderboard, 200);
  });

  test("partida activa finalizada por el creador (endGame) no produce ganador", async () => {
    const manoP1 = deckFrom(["red:1"]);
    const manoP2 = deckFrom(["green:2"]);
    const deck = buildDealDeck(2, 1, [manoP1, manoP2], { color: "blue", value: "0" });
    const { gameId, players, creator } = await setupGame({ playerCount: 2, cardsPerPlayer: 1, deck });

    const endResp = await apiFetch("/api/games/" + gameId + "/end", {
      method: "POST",
      token: creator.token,
    });
    expectStatus(endResp, 200);

    const state = await readState(gameId);
    expect(state.winner).toBeNull();
    expect(state.scores).toBeNull();
  });
});
