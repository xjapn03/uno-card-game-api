// ============================================================================
// FLUJO 2 — Gestion de sesiones de juego (E2E real: fetch -> Express -> BD)
// ----------------------------------------------------------------------------
// Escenario de negocio: un grupo de jugadores crea una sala, se une, se marca
// listo, inicia la partida y recibe cartas. Cubre tambien las salidas
// alternativas: abandono, cancelacion, cambios de listo y validaciones de
// autorizacion.
//
// Endpoints cubiertos:
//   POST /api/games           (201 | 400 | 401 | 409)
//   POST /api/games/:id/join  (200 | 400 | 401 | 404 | 409)
//   POST /api/games/:id/ready (200 | 401 | 409)
//   POST /api/games/:id/unready (200 | 401 | 409)
//   POST /api/games/:id/start (200 | 400 | 401 | 403 | 409)
//   POST /api/games/:id/deal  (200 | 400 | 401 | 403)
//   POST /api/games/:id/leave (200 | 401 | 409)
//   POST /api/games/:id/end   (200 | 401 | 403 | 409)
//
// Efectos secundarios: la sala queda persistida en PostgreSQL, los
// jugadores aparecen en GET /api/games/:id/players, el reparto asigna cartas
// a cada jugador, y el abandono libera la plaza.
// ============================================================================

import {
  apiFetch,
  expectStatus,
  createAuthenticatedUser,
  createGame,
  joinGame,
  readyUp,
  unreadyUp,
  startGame,
  dealCards,
  leaveGame,
  endGame,
  getPlayers,
} from "./helpers.js";

describe("Flujo 2 — Gestion de sesiones de juego", () => {
  test("ciclo completo: crear sala -> unirse -> listo -> iniciar -> repartir -> abandonar", async () => {
    const host = await createAuthenticatedUser("host");
    const guest = await createAuthenticatedUser("guest");
    const gameId = await createGame(host.token, { title: "Sala E2E", maxPlayers: 2 });

    let players = await getPlayers(gameId);
    expectStatus(players, 200);
    expect(players.body.players.some((p) => p.user === host.username)).toBe(true);

    expectStatus(await joinGame(gameId, guest.token), 200);

    players = await getPlayers(gameId);
    expectStatus(players, 200);
    expect(players.body.players.length).toBe(2);

    expectStatus(await readyUp(gameId, host.token), 200);
    expectStatus(await readyUp(gameId, guest.token), 200);
    expectStatus(await startGame(gameId, host.token), 200);
    expectStatus(await dealCards(gameId, host.token, { cardsPerPlayer: 7 }), 200);

    const state = await apiFetch("/api/games/" + gameId + "/state");
    expectStatus(state, 200);
    expect(state.body.players[host.username]?.cards).toBe(7);
    expect(state.body.players[guest.username]?.cards).toBe(7);

    expectStatus(await leaveGame(gameId, guest.token), 200);
  });

  test("el creador puede finalizar la partida activa (endGame)", async () => {
    const host = await createAuthenticatedUser("host-end");
    const guest = await createAuthenticatedUser("guest-end");
    const gameId = await createGame(host.token, { title: "Endable", maxPlayers: 2 });
    expectStatus(await joinGame(gameId, guest.token), 200);
    expectStatus(await readyUp(gameId, host.token), 200);
    expectStatus(await readyUp(gameId, guest.token), 200);
    expectStatus(await startGame(gameId, host.token), 200);

    expectStatus(await endGame(gameId, host.token), 200);

    // La partida quedo marcada finished: el estado ya no es jugable.
    const statusResp = await apiFetch("/api/games/" + gameId);
    expectStatus(statusResp, 200);
    expect(statusResp.body.status).toBe("finished");
  });

  test("solo el creador puede iniciar la partida (403)", async () => {
    const host = await createAuthenticatedUser("host403");
    const guest = await createAuthenticatedUser("guest403");
    const gameId = await createGame(host.token, { title: "403 test", maxPlayers: 2 });
    expectStatus(await joinGame(gameId, guest.token), 200);
    expectStatus(await readyUp(gameId, host.token), 200);
    expectStatus(await readyUp(gameId, guest.token), 200);
    const response = await startGame(gameId, guest.token);
    expectStatus(response, 403);
  });

  test("validacion: 400 si falta el titulo al crear sala", async () => {
    const user = await createAuthenticatedUser("valid-title");
    const response = await apiFetch("/api/games", {
      method: "POST",
      token: user.token,
      body: { maxPlayers: 2 },
    });
    expectStatus(response, 400);
    expect(response.body.errors).toBeDefined();
  });

  test("valida solicitud con 401 si no hay token", async () => {
    const response = await apiFetch("/api/games", {
      method: "POST",
      body: { title: "Sin auth", maxPlayers: 2 },
    });
    expectStatus(response, 401);
  });

  test("unirse a sala inexistente devuelve 404", async () => {
    const user = await createAuthenticatedUser("404join");
    expectStatus(await joinGame(999999, user.token), 404);
  });

  test("unirse a sala llena devuelve 409", async () => {
    const host = await createAuthenticatedUser("full-host");
    const guest = await createAuthenticatedUser("full-guest");
    const intruder = await createAuthenticatedUser("intruder");
    const gameId = await createGame(host.token, { title: "Full", maxPlayers: 2 });
    expectStatus(await joinGame(gameId, guest.token), 200);
    const response = await joinGame(gameId, intruder.token);
    expectStatus(response, 409);
  });

  test("alternar ready/unready (H35)", async () => {
    const host = await createAuthenticatedUser("rdyhost");
    const guest = await createAuthenticatedUser("rdyguest");
    const gameId = await createGame(host.token, { title: "ReadyToggle", maxPlayers: 2 });
    expectStatus(await joinGame(gameId, guest.token), 200);
    expectStatus(await readyUp(gameId, host.token), 200);
    expectStatus(await unreadyUp(gameId, host.token), 200);
    expectStatus(await readyUp(gameId, host.token), 200);
    expectStatus(await readyUp(gameId, guest.token), 200);
    expectStatus(await startGame(gameId, host.token), 200);
  });
});
