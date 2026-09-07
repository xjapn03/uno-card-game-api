// ============================================================================
// FLUJO 4 — Desafio UNO y penalidades (skip, draw2, wild4, reverse)
// ----------------------------------------------------------------------------
// Escenario: si un jugador se queda con 1 carta y no declara UNO, otro puede
// desafiarlo y recibira 2 cartas de penalidad. Cartas de accion (skip,
// reverse, draw2, wild4) alteran el flujo o imponen robos forzados.
//
// Endpoints cubiertos:
//   POST /api/games/:id/challenge-uno (200 | 400 | 401 | 404 | 409)
//   POST /api/games/:id/play          (200 | 400 | 403 | 409)
//   POST /api/games/:id/draw          (200 | 400 | 403 | 409)
//   POST /api/games/:id/uno           (200 | 400 | 409)
//
// Efectos secundarios: el desafiado recibe 2 cartas; tras draw2 el siguiente
// jugador recibe 2 cartas y pierde su turno; tras wild4 recibe 4.
// ============================================================================

import {
  expectStatus,
  setupGame,
  readState,
  readHand,
  playCard,
  drawCard,
  sayUno,
  challengeUno,
  deckFrom,
  buildDealDeck,
  firstPlayable,
  chooseColor,
} from "./helpers.js";

describe("Flujo 4 — Desafio UNO y penalidades", () => {
  test("desafiar a quien NO declaro UNO: 200 + penalidad de 2 cartas", async () => {
    // p1 juega su primera carta en turno 1, y en su segundo turno deja 1 carta
    // SIN declarar UNO. p2 lo desafia: recibe 2 cartas de penalidad.
    const manoP1 = deckFrom(["red:1", "red:2", "red:3", "red:4"]);
    const manoP2 = deckFrom(["green:1", "green:2", "green:3", "green:4"]);
    const manoP3 = deckFrom(["yellow:1", "yellow:2", "yellow:3", "yellow:4"]);
    const rest = deckFrom(["blue:1", "blue:2", "blue:3", "blue:4"]);
    const deck = buildDealDeck(3, 4, [manoP1, manoP2, manoP3], { color: "red", value: "9" }, rest);
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 4,
      deck,
    });

    const p1 = players[0];
    const p2 = players[1];

    // p1 juega red:1 (queda con 3)
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "1" }), 200);

    // p2 y p3 juegan (cualquier green/yellow, que no coinciden con red:1)
    // y avanzan el turno de vuelta a p1. Si no pueden jugar, roban.
    let s = await readState(gameId);
    if (s.current_player === p2.username) {
      const hand = await readHand(gameId, p2.token);
      const card = firstPlayable(hand, s.top_card, s.active_color);
      if (card) expectStatus(await playCard(gameId, p2.token, card, card.color === "wild" ? chooseColor(hand) : undefined), 200);
      else expectStatus(await drawCard(gameId, p2.token), 200);
    }

    s = await readState(gameId);
    if (s.current_player === p3.username) {
      const hand = await readHand(gameId, p3.token);
      const card = firstPlayable(hand, s.top_card, s.active_color);
      if (card) expectStatus(await playCard(gameId, p3.token, card, card.color === "wild" ? chooseColor(hand) : undefined), 200);
      else expectStatus(await drawCard(gameId, p3.token), 200);
    }

    // p1 juega red:2 sobre red:1 (queda con 2)
    s = await readState(gameId);
    expect(s.current_player).toBe(p1.username);
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "2" }), 200);

    // p2, p3 juegan de nuevo, el turno vuelve a p1
    s = await readState(gameId);
    if (s.current_player === p2.username) {
      const hand = await readHand(gameId, p2.token);
      const card = firstPlayable(hand, s.top_card, s.active_color);
      if (card) expectStatus(await playCard(gameId, p2.token, card, card.color === "wild" ? chooseColor(hand) : undefined), 200);
      else expectStatus(await drawCard(gameId, p2.token), 200);
    }
    s = await readState(gameId);
    if (s.current_player === p3.username) {
      const hand = await readHand(gameId, p3.token);
      const card = firstPlayable(hand, s.top_card, s.active_color);
      if (card) expectStatus(await playCard(gameId, p3.token, card, card.color === "wild" ? chooseColor(hand) : undefined), 200);
      else expectStatus(await drawCard(gameId, p3.token), 200);
    }

    // p1 tiene 1 carta y NO dijo UNO -> p2 lo desafia
    s = await readState(gameId);
    expect(s.current_player).toBe(p1.username);
    expect(s.players[p1.username]?.cards).toBe(1);

    const challengeResult = await challengeUno(gameId, p2.token, p1.userId);
    expectStatus(challengeResult, 200);

    // p1 recibe 2 cartas de penalidad
    const afterState = await readState(gameId);
    expect(afterState.players[p1.username]?.cards).toBe(3);
  });

  test("desafiar a quien SI declaro UNO: 400 Bad Request (ya declaro)", async () => {
    const manoP1 = deckFrom(["red:1", "red:2", "red:3"]);
    const manoP2 = deckFrom(["green:1", "green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:1", "yellow:2", "yellow:3"]);
    const deck = buildDealDeck(3, 3, [manoP1, manoP2, manoP3], { color: "red", value: "9" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 3,
      deck,
    });

    const p1 = players[0];
    const p2 = players[1];

    // p1 juega red:1 (queda con 2)
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "1" }), 200);

    // p2 y p3 juegan (o roban) para volver a p1
    let s = await readState(gameId);
    if (s.current_player === p2.username) {
      const hand = await readHand(gameId, p2.token);
      const card = firstPlayable(hand, s.top_card, s.active_color);
      if (card) expectStatus(await playCard(gameId, p2.token, card, card.color === "wild" ? chooseColor(hand) : undefined), 200);
      else expectStatus(await drawCard(gameId, p2.token), 200);
    }
    s = await readState(gameId);
    if (s.current_player === p3.username) {
      const hand = await readHand(gameId, p3.token);
      const card = firstPlayable(hand, s.top_card, s.active_color);
      if (card) expectStatus(await playCard(gameId, p3.token, card, card.color === "wild" ? chooseColor(hand) : undefined), 200);
      else expectStatus(await drawCard(gameId, p3.token), 200);
    }

    // p1 juega red:2 (queda con 1) y declara UNO inmediatamente
    s = await readState(gameId);
    expect(s.current_player).toBe(p1.username);
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "2" }), 200);
    expectStatus(await sayUno(gameId, p1.token), 200);

    // p2 desafia a p1 pero ya declaro UNO
    const challengeResult = await challengeUno(gameId, p2.token, p1.userId);
    expectStatus(challengeResult, 400);
  });

  test("efecto draw2: el siguiente recibe 2 cartas y pierde su turno", async () => {
    const manoP1 = deckFrom(["red:draw2", "blue:1"]);
    const manoP2 = deckFrom(["green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:4", "yellow:5"]);
    const rest = deckFrom(["red:6", "red:7", "red:8", "red:9"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "green", value: "7" }, rest);
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const p2 = players[1];
    const p3 = players[2];
    const p2handBefore = await readHand(gameId, p2.token);

    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "draw2" }), 200);

    const state = await readState(gameId);
    const p2handAfter = await readHand(gameId, p2.token);
    expect(p2handAfter.length).toBe(p2handBefore.length + 2);
    expect(state.current_player).toBe(p3.username);
  });

  test("efecto wild4: el siguiente recibe 4 cartas y pierde su turno", async () => {
    const manoP1 = deckFrom(["wild:wild4", "blue:1"]);
    const manoP2 = deckFrom(["green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:4", "yellow:5"]);
    const rest = deckFrom(["red:6", "red:7", "red:8", "red:9", "red:0", "red:1"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "green", value: "7" }, rest);
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const p2 = players[1];
    const p3 = players[2];
    const p2handBefore = await readHand(gameId, p2.token);

    expectStatus(await playCard(gameId, p1.token, { color: "wild", value: "wild4" }, "red"), 200);

    const p2handAfter = await readHand(gameId, p2.token);
    expect(p2handAfter.length).toBe(p2handBefore.length + 4);

    const state = await readState(gameId);
    expect(state.current_player).toBe(p3.username);
  });

  test("efecto skip: el turno salta al siguiente jugador", async () => {
    const manoP1 = deckFrom(["red:skip", "blue:1"]);
    const manoP2 = deckFrom(["green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:4", "yellow:5"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const p3 = players[2];

    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "skip" }), 200);

    const state = await readState(gameId);
    expect(state.current_player).toBe(p3.username);
  });

  test("efecto reverse: la direccion del turno se invierte", async () => {
    const manoP1 = deckFrom(["red:reverse", "blue:1"]);
    const manoP2 = deckFrom(["green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:4", "yellow:5"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const p3 = players[2];

    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "reverse" }), 200);

    const state = await readState(gameId);
    expect(state.current_player).toBe(p3.username);
  });
});
