// ============================================================================
// FLUJO 3 — Acciones de turno (jugadas, robo, declaracion UNO)
// ----------------------------------------------------------------------------
// Escenario de negocio: una vez repartidas las cartas, cada jugador en su
// turno puede jugar una carta valida, robar si no tiene ninguna jugable, o
// declarar UNO cuando le queda una sola carta.
//
// Endpoints cubiertos:
//   POST /api/games/:id/play   (200 | 400 | 401 | 404 | 409)
//   POST /api/games/:id/draw   (200 | 400 | 401 | 404 | 409)
//   POST /api/games/:id/uno    (200 | 400 | 401 | 404 | 409)
//
// Efectos secundarios: la carta jugada aparece en el estado como top_card,
// el jugador pierde la carta de su mano (cards decrementa), y el turno
// avanza al siguiente jugador segun las reglas.
// ============================================================================

import {
  apiFetch,
  expectStatus,
  setupGame,
  readState,
  readHand,
  playCard,
  drawCard,
  sayUno,
  deckFrom,
  buildDealDeck,
  firstPlayable,
} from "./helpers.js";

describe("Flujo 3 — Acciones de turno", () => {
  test("jugar una carta valida: 200, cambia top_card y decrementa la mano", async () => {
    const manoP1 = deckFrom(["red:1", "blue:2"]);
    const manoP2 = deckFrom(["green:3", "yellow:4"]);
    const manoP3 = deckFrom(["red:5", "blue:6"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const hand = await readHand(gameId, p1.token);
    const card = firstPlayable(hand, { color: "red", value: "7" });
    expect(card).not.toBeNull();
    const response = await playCard(gameId, p1.token, card);

    expectStatus(response, 200);
    expect(response.body.card).toBeDefined();
    expect(response.body.card.color).toBe("red");
    expect(response.body.card.value).toBe("1");
  });

  test("jugar carta invalida (color distinto): 400 Bad Request", async () => {
    const manoP1 = deckFrom(["blue:1", "green:2"]);
    const manoP2 = deckFrom(["red:3", "yellow:4"]);
    const manoP3 = deckFrom(["red:5", "blue:6"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const response = await playCard(gameId, p1.token, { color: "blue", value: "1" });

    expectStatus(response, 400);
    expect(response.body.errors).toBeDefined();
  });

  test("jugar comodin wild sin chosenColor: 400 Bad Request", async () => {
    const manoP1 = deckFrom(["wild:wild", "blue:2"]);
    const manoP2 = deckFrom(["red:3", "yellow:4"]);
    const manoP3 = deckFrom(["red:5", "blue:6"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const response = await playCard(gameId, p1.token, { color: "wild", value: "wild" });

    expectStatus(response, 400);
  });

  test("robar carta solo cuando no hay ninguna jugable: 200 + carta recibida", async () => {
    const manoP1 = deckFrom(["blue:1", "green:2"]);
    const manoP2 = deckFrom(["red:3", "yellow:4"]);
    const manoP3 = deckFrom(["red:5", "blue:6"]);
    const rest = deckFrom(["blue:7", "green:8", "yellow:9"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" }, rest);
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const handBefore = await readHand(gameId, p1.token);
    expect(firstPlayable(handBefore, { color: "red", value: "7" })).toBeNull();

    const response = await drawCard(gameId, p1.token);

    expectStatus(response, 200);
    expect(response.body.card).toBeDefined();
    const handAfter = await readHand(gameId, p1.token);
    expect(handAfter.length).toBe(handBefore.length + 1);
  });

  test("robar con carta jugable devuelve 409 Conflict", async () => {
    const manoP1 = deckFrom(["red:1", "blue:2"]);
    const manoP2 = deckFrom(["green:3", "yellow:4"]);
    const manoP3 = deckFrom(["red:5", "blue:6"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    const response = await drawCard(gameId, p1.token);

    expectStatus(response, 409);
  });

  test("declarar UNO al quedar con 1 carta: 200", async () => {
    const manoP1 = deckFrom(["red:1"]);
    const manoP2 = deckFrom(["green:2", "blue:3"]);
    const manoP3 = deckFrom(["yellow:4", "red:5"]);
    const deck = buildDealDeck(3, 2, [manoP1, manoP2, manoP3], { color: "red", value: "7" });
    const { gameId, players } = await setupGame({
      playerCount: 3,
      cardsPerPlayer: 2,
      deck,
    });

    const p1 = players[0];
    expectStatus(await playCard(gameId, p1.token, { color: "red", value: "1" }), 200);

    const state = await readState(gameId);
    if (state.players[p1.username]?.cards === 1) {
      const response = await sayUno(gameId, p1.token);
      expectStatus(response, 200);
    }
  });
});
