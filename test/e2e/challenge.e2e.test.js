// ============================================================================
// FLUJO 4 — Desafio UNO y penalidades (skip, draw2, wild4, reverse)
// ----------------------------------------------------------------------------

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
} from "./helpers.js";

describe("Flujo 4 — Desafio UNO y penalidades", () => {
  test("desafiar a quien NO declaro UNO: 200 + penalidad de 2 cartas", async () => {
    // p1 juega su unica carta jugable (red:1) y queda con 1 carta (red:2).
    // p2 desafia inmediatamente a p1, que no declaro UNO. Penalidad: 2 cartas.
    const manoP1 = deckFrom(["red:1", "red:2"]);
    const manoP2 = deckFrom(["green:3", "green:4"]);
    const resto = deckFrom(["blue:5", "blue:6", "blue:7"]);
    const deck = buildDealDeck(2, 2, [manoP1, manoP2], { color: "red", value: "9" }, resto);
    const { gameId, players } = await setupGame({ playerCount: 2, cardsPerPlayer: 2, deck });

    const p1 = players[0], p2 = players[1];

    // p1 juega red:1 sobre red:9 -> top=red:1, p1 queda con red:2 (1 carta)
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "1" }), 200);

    // p2 desafia a p1 por no haber dicho UNO
    const challengeResult = await challengeUno(gameId, p2.token, p1.userId);
    expectStatus(challengeResult, 200);

    // p1 recibe 2 cartas de penalidad: tenia 1 + 2 = 3
    const state = await readState(gameId);
    expect(state.players[p1.username]?.cards).toBe(3);
  });

  test("desafiar a quien SI declaro UNO: 400 Bad Request", async () => {
    const manoP1 = deckFrom(["red:1", "red:2"]);
    const manoP2 = deckFrom(["green:3", "green:4"]);
    const resto = deckFrom(["blue:5", "blue:6", "blue:7"]);
    const deck = buildDealDeck(2, 2, [manoP1, manoP2], { color: "red", value: "9" }, resto);
    const { gameId, players } = await setupGame({ playerCount: 2, cardsPerPlayer: 2, deck });

    const p1 = players[0], p2 = players[1];

    // p1 juega red:1 -> queda con 1 carta y SI declara UNO
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "1" }), 200);

    const state = await readState(gameId);
    expect(state.players[p1.username]?.cards).toBe(1);
    expectStatus(await sayUno(gameId, p1.token), 200);

    // p2 desafia a p1, pero ya declaro UNO -> 400
    const challengeResult = await challengeUno(gameId, p2.token, p1.userId);
    expectStatus(challengeResult, 400);
  });

  test("efecto draw2: el siguiente recibe 2 cartas y pierde su turno", async () => {
    const manoP1 = deckFrom(["red:draw2", "blue:1"]);
    const manoP2 = deckFrom(["green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:4", "yellow:5"]);
    const rest = deckFrom(["red:6", "red:7", "red:8", "red:9"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" }, rest);
    const { gameId, players } = await setupGame({ playerCount: 3, cardsPerPlayer: 2, deck });

    const p1 = players[0], p2 = players[1], p3 = players[2];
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
    const { gameId, players } = await setupGame({ playerCount: 3, cardsPerPlayer: 2, deck });

    const p1 = players[0], p2 = players[1], p3 = players[2];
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
    const { gameId, players } = await setupGame({ playerCount: 3, cardsPerPlayer: 2, deck });

    const p1 = players[0], p3 = players[2];

    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "skip" }), 200);

    const state = await readState(gameId);
    expect(state.current_player).toBe(p3.username);
  });

  test("efecto reverse: la direccion del turno se invierte", async () => {
    const manoP1 = deckFrom(["red:reverse", "blue:1"]);
    const manoP2 = deckFrom(["green:2", "green:3"]);
    const manoP3 = deckFrom(["yellow:4", "yellow:5"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({ playerCount: 3, cardsPerPlayer: 2, deck });

    const p1 = players[0], p3 = players[2];

    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "reverse" }), 200);

    const state = await readState(gameId);
    expect(state.current_player).toBe(p3.username);
  });
});
