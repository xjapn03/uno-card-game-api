import { jest } from "@jest/globals";

// MOCKEO ESM (patron del proyecto): el service depende del CONTRATO del
// repositorio de estado (getState/saveState), no de su implementacion.
// Tambien se mockean los repositorios que usa game-status.service.js
// (updateGameById, findPlayerByUserId, createScore) para el escenario de
// victoria del Req. 7.
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
  saveState: jest.fn(),
  // withGameLock se mockea como passthrough (la serializacion se prueba en
  // game-state.repository.test.js).
  withGameLock: async (gameId, fn) => fn(),
  // appendToHistory se mockea con su implementacion real (push inmutable)
  // para que los services que la usan sigan componiendo el historial.
  appendToHistory: (history, entry) => [...history, entry],
}));

jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  findGameById: jest.fn(), // lo necesita deck.service (shuffleDeck via import)
  updateGameById: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/player.repository.js", () => ({
  findPlayerByUserId: jest.fn(),
}));
jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  createScore: jest.fn(),
}));
// H2: game-status.service importa la invalidacion del leaderboard cacheado.
jest.unstable_mockModule("../../../src/middlewares/cache.instance.js", () => ({
  invalidateLeaderboard: jest.fn(),
}));

const { getState, saveState } =
  await import("../../../src/repositories/game-state.repository.js");
const { updateGameById } = await import("../../../src/repositories/game.repository.js");
const { findPlayerByUserId } = await import("../../../src/repositories/player.repository.js");
const { createScore } = await import("../../../src/repositories/score.repository.js");
const { invalidateLeaderboard } = await import("../../../src/middlewares/cache.instance.js");
const {
  playCard,
  drawCard,
  endTurn,
  findPlayableCards,
  hasPlayableCard,
} = await import("../../../src/services/turn.service.js");

// Fabrica un estado de partida realista (misma forma que crea deck.service en
// el reparto): jugadores 1 y 2, el turno empieza en el jugador 1 (index 0).
// direction: 1 = sentido horario; -1 = antihorario (Req. 6 - Reverse).
const buildState = (overrides = {}) => ({
  deck: [{ color: "red", value: "1" }],
  hands: {
    1: [
      { color: "red", value: "5" },
      { color: "blue", value: "7" },
    ],
    2: [{ color: "green", value: "3" }],
  },
  playersOrder: [1, 2],
  discardPile: [{ color: "red", value: "8" }],
  turnHistory: [],
  unoCalled: {},
  currentIndex: 0,
  direction: 1,
  ...overrides,
});

// Estado con 3 jugadores para probar los efectos Skip/Reverse con claridad.
// Nota: jugador 1 lleva una carta de RESPALDO ademas de la especial, para que
// al jugar la especial su mano no quede vacia (si quedara vacia, Req. 7
// terminaria la partida sin avanzar el turno).
const threePlayerState = (overrides = {}) =>
  buildState({
    deck: [{ color: "yellow", value: "2" }],
    hands: {
      1: [
        { color: "red", value: "skip" },
        { color: "yellow", value: "9" },
      ],
      2: [{ color: "green", value: "3" }],
      3: [{ color: "blue", value: "7" }],
    },
    playersOrder: [1, 2, 3],
    ...overrides,
  });

describe("turn.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("playCard", () => {
    test("retorna 400 cuando la carta es obligatoria (body/evento vacio)", async () => {
      // Arrange: sin estado (ni siquiera debe consultarse la partida)
      // Act
      const result = await playCard(1, 1, undefined);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("La carta es obligatoria.");
      expect(getState).not.toHaveBeenCalled();
    });

    test("juega una carta valida: la saca de la mano, la agrega al descarte y avanza el turno", async () => {
      // Arrange
      getState.mockReturnValue(buildState());

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(getState).toHaveBeenCalledWith(1); // la pipeline no debe perder el gameId
      expect(result).toEqual({ success: true, data: { message: "Card played successfully" } });
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[1]).toHaveLength(1); // la carta ya no esta en la mano
      expect(saved.hands[1]).not.toContainEqual({ color: "red", value: "5" });
      expect(saved.discardPile.at(-1)).toEqual({ color: "red", value: "5" }); // nueva carta superior
      expect(saved.currentIndex).toBe(1); // el turno pasa al jugador 2
      expect(saved.activeColor).toBe("red"); // una carta normal fija el color activo
    });

    test("rechaza jugar sobre una partida ya terminada (H30: sin doble score)", async () => {
      // Arrange: el estado quedo marcado como finished (fin de partida previo).
      getState.mockReturnValue(buildState({ status: "finished" }));

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.errors).toContain("La partida ya termino.");
      expect(saveState).not.toHaveBeenCalled();
    });

    test("un comodin guarda el color activo elegido (chosenColor)", async () => {
      // Arrange
      getState.mockReturnValue(
        buildState({
          hands: {
            1: [{ color: "wild", value: "wild" }, { color: "blue", value: "7" }],
            2: [{ color: "green", value: "3" }],
          },
          discardPile: [{ color: "yellow", value: "2" }],
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "wild", value: "wild" }, "red");

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.activeColor).toBe("red");
    });

    test("un comodin sin chosenColor se rechaza con 400 (H28)", async () => {
      // Arrange: un cliente malicioso emite play-card con wild pero sin color.
      getState.mockReturnValue(
        buildState({
          hands: {
            1: [{ color: "wild", value: "wild" }, { color: "blue", value: "7" }],
            2: [{ color: "green", value: "3" }],
          },
          discardPile: [{ color: "yellow", value: "2" }],
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "wild", value: "wild" });

      // Assert: sin chosenColor, activeColor quedaria null y el siguiente
      // jugador podria tirar CUALQUIER carta sobre el comodin (regla rota).
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("Debes elegir un color al jugar un comodin.");
      expect(saveState).not.toHaveBeenCalled();
    });

    test("un comodin con chosenColor invalido se rechaza con 400 (H28)", async () => {
      // Arrange: color inexistente (p. ej. "purple").
      getState.mockReturnValue(
        buildState({
          hands: {
            1: [{ color: "wild", value: "wild" }, { color: "blue", value: "7" }],
            2: [{ color: "green", value: "3" }],
          },
          discardPile: [{ color: "yellow", value: "2" }],
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "wild", value: "wild" }, "purple");

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(saveState).not.toHaveBeenCalled();
    });

    test("un draw2 informa la penalidad al siguiente jugador", async () => {
      // Arrange: mazo con 4 cartas para la penalidad de 2
      getState.mockReturnValue(
        buildState({
          deck: [
            { color: "green", value: "2" },
            { color: "green", value: "3" },
            { color: "green", value: "4" },
            { color: "green", value: "5" },
          ],
          hands: {
            1: [{ color: "red", value: "draw2" }, { color: "blue", value: "9" }],
            2: [{ color: "green", value: "3" }],
          },
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "red", value: "draw2" });

      // Assert: penalidad para el jugador 2 (2 cartas) y su mano crece
      expect(result.success).toBe(true);
      expect(result.data.penalty).toEqual({ user_id: 2, card_count: 2 });
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[2]).toHaveLength(3);
    });

    test("resetea unoCalled del jugador tras jugar (ya no tiene 1 carta)", async () => {
      // Arrange: jugador 1 habia dicho UNO (mano de 1 carta) y juega su carta
      getState.mockReturnValue(
        buildState({
          hands: { 1: [{ color: "red", value: "5" }], 2: [{ color: "green", value: "3" }] },
          unoCalled: { 1: true },
        })
      );
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      findPlayerByUserId.mockResolvedValue({ id: 10, userId: 1 });
      createScore.mockResolvedValue({ id: 1 });

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.unoCalled[1]).toBe(false);
    });

    test("jugar la ultima carta finaliza la partida y calcula el puntaje (Req. 7)", async () => {
      // Arrange: jugador 1 juega su unica carta (red-5 sobre red-8) y gana.
      getState.mockReturnValue(
        buildState({
          hands: {
            1: [{ color: "red", value: "5" }],
            2: [{ color: "green", value: "3" }],
          },
        })
      );
      updateGameById.mockResolvedValue({ id: 1, status: "finished" });
      findPlayerByUserId.mockResolvedValue({ id: 10, userId: 1 });
      createScore.mockResolvedValue({ id: 1 });

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result.success).toBe(true);
      expect(result.data.game_over).toBe(true);
      expect(result.data.winner).toBe(1);
      expect(result.data.score).toBe(3); // la carta del jugador 2 vale 3
      expect(updateGameById).toHaveBeenCalledWith(1, { status: "finished" });
      expect(createScore).toHaveBeenCalledWith({ playerId: 10, gameId: 1, score: 3 });
      const saved = saveState.mock.calls[0][1];
      expect(saved.status).toBe("finished");
      expect(saved.winnerId).toBe(1);
    });

    test("retorna 409 cuando el juego no tiene una partida repartida", async () => {
      // Arrange
      getState.mockReturnValue(null);

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test("retorna 403 cuando no es el turno del jugador", async () => {
      // Arrange: el turno (index 1) es del jugador 2
      getState.mockReturnValue(buildState({ currentIndex: 1 }));

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(403);
      expect(result.errors).toContain("No es tu turno.");
    });

    test("retorna 400 cuando la carta no esta en la mano del jugador", async () => {
      // Arrange
      getState.mockReturnValue(buildState());

      // Act: el jugador 1 no tiene una carta amarilla 9
      const result = await playCard(1, 1, { color: "yellow", value: "9" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("No tienes esa carta en tu mano.");
    });

    test("retorna 400 cuando la carta no es jugable sobre la carta actual", async () => {
      // Arrange: topCard es red-8; el jugador 1 tiene blue-7 (no coincide)
      getState.mockReturnValue(buildState());

      // Act
      const result = await playCard(1, 1, { color: "blue", value: "7" });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("La carta no se puede jugar sobre la carta actual.");
    });

    test("permite jugar cualquier carta cuando el comodin esta en la pila (fix wild)", async () => {
      // Arrange: topCard es wild (en pila); el jugador 1 juega blue-7 (no comodin)
      getState.mockReturnValue(
        buildState({
          discardPile: [{ color: "wild", value: "wild" }],
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "blue", value: "7" });

      // Assert
      expect(result.success).toBe(true);
    });

    test("el turno avanza en circulo (vuelve al primero cuando era el ultimo)", async () => {
      // Arrange: turno del jugador 2 (index 1) quien tiene green-3 y red-9
      getState.mockReturnValue(
        buildState({
          currentIndex: 1,
          hands: {
            1: [{ color: "red", value: "5" }],
            2: [
              { color: "green", value: "3" },
              { color: "red", value: "9" },
            ],
          },
        })
      );

      // Act: jugador 2 juega red-9 sobre red-8 (valido por color)
      const result = await playCard(1, 2, { color: "red", value: "9" });

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.currentIndex).toBe(0); // (1 + 1) % 2 = 0 -> vuelve al jugador 1
    });
  });

  describe("findPlayableCards (GENERADOR - Req. 3)", () => {
    test("encuentra todas las cartas jugables de la mano", () => {
      // Arrange
      const hand = [
        { color: "red", value: "1" },
        { color: "blue", value: "3" },
        { color: "red", value: "7" },
        { color: "wild", value: "wild" },
      ];
      const topCard = { color: "red", value: "5" };

      // Act
      const playable = [...findPlayableCards(hand, topCard)];

      // Assert: por color (red-1, red-7) y comodin; blue-3 queda fuera
      expect(playable).toEqual([
        { color: "red", value: "1" },
        { color: "red", value: "7" },
        { color: "wild", value: "wild" },
      ]);
    });

    test("es perezoso: puede cortarse en el primer yield sin recorrer toda la mano", () => {
      // Arrange
      const hand = [
        { color: "blue", value: "1" },
        { color: "red", value: "2" }, // primera jugable (red sobre red)
        { color: "green", value: "3" },
      ];
      const topCard = { color: "red", value: "5" };

      // Act: pedimos solo el primer elemento del generador.
      const iterator = findPlayableCards(hand, topCard);
      const first = iterator.next();

      // Assert
      expect(first.done).toBe(false);
      expect(first.value).toEqual({ color: "red", value: "2" });
    });

    test("no produce ninguna carta cuando no hay jugadas validas", () => {
      // Arrange
      const hand = [{ color: "blue", value: "7" }];
      const topCard = { color: "red", value: "5" };

      // Act / Assert
      expect([...findPlayableCards(hand, topCard)]).toHaveLength(0);
    });

    test("hasPlayableCard es true/false segun exista al menos una jugable", () => {
      // Arrange / Act / Assert
      expect(
        hasPlayableCard([{ color: "red", value: "2" }], { color: "red", value: "5" })
      ).toBe(true);
      expect(
        hasPlayableCard([{ color: "blue", value: "7" }], { color: "red", value: "5" })
      ).toBe(false);
    });

    test("sobre un comodin, respeta el color activo (fix: robo bloqueado)", () => {
      // Arrange: wild en pila con color activo verde; la mano solo tiene 5 amarillo
      const topCard = { color: "wild", value: "wild" };

      // Act / Assert
      // Sin color activo, cualquier carta era "jugable" (comportamiento original).
      expect([...findPlayableCards([{ color: "yellow", value: "5" }], topCard)]).toHaveLength(1);
      // Con color activo verde, el 5 amarillo NO es jugable -> el jugador puede robar.
      expect(
        hasPlayableCard([{ color: "yellow", value: "5" }], topCard, "green")
      ).toBe(false);
      // Una carta verde SI es jugable sobre el comodin verde.
      expect(
        hasPlayableCard([{ color: "green", value: "3" }], topCard, "green")
      ).toBe(true);
      // Un comodin siempre es jugable.
      expect(
        hasPlayableCard([{ color: "wild", value: "wild4" }], topCard, "green")
      ).toBe(true);
    });
  });

  describe("drawCard", () => {
    test("roba una carta cuando no hay jugadas validas y avanza el turno", async () => {
      // Arrange: jugador 1 en turno, topCard red-8, su unica carta es blue-7 (no jugable)
      getState.mockReturnValue(
        buildState({
          deck: [{ color: "green", value: "9" }],
          hands: {
            1: [{ color: "blue", value: "7" }],
            2: [{ color: "green", value: "3" }],
          },
        })
      );

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data.card).toEqual({ color: "green", value: "9" });
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[1]).toEqual([
        { color: "blue", value: "7" },
        { color: "green", value: "9" },
      ]);
      expect(saved.deck).toEqual([]); // el mazo quedo vacio tras robar
      expect(saved.currentIndex).toBe(1); // el turno avanza
    });

    test("resetea unoCalled del jugador tras robar (la mano vuelve a >1 carta)", async () => {      // Arrange: jugador 1 habia dicho UNO (1 carta) y ahora roba
      getState.mockReturnValue(
        buildState({
          deck: [{ color: "green", value: "9" }],
          hands: { 1: [{ color: "blue", value: "7" }], 2: [{ color: "green", value: "3" }] },
          unoCalled: { 1: true },
        })
      );

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.unoCalled[1]).toBe(false);
    });

    test("roba cuando la superior es un comodin y la unica carta no coincide con el color activo (fix wild)", async () => {
      // Arrange: wild en pila con color activo verde; jugador 1 solo tiene
      // un 5 amarillo (no jugable). Antes quedaba trabado: no podia jugar la
      // carta y el robo se rechazaba porque se ignoraba el color activo.
      getState.mockReturnValue(
        buildState({
          deck: [{ color: "red", value: "9" }],
          discardPile: [{ color: "wild", value: "wild" }],
          activeColor: "green",
          hands: {
            1: [{ color: "yellow", value: "5" }],
            2: [{ color: "green", value: "3" }],
          },
        })
      );

      // Act
      const result = await drawCard(1, 1);

      // Assert: el robo es valido
      expect(result.success).toBe(true);
      expect(result.data.card).toEqual({ color: "red", value: "9" });
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[1]).toEqual([
        { color: "yellow", value: "5" },
        { color: "red", value: "9" },
      ]);
      expect(saved.currentIndex).toBe(1);
    });

    test("retorna 409 cuando el jugador tiene cartas jugables (no puede forzar robo)", async () => {
      // Arrange: jugador 1 tiene red-5 jugable sobre red-8
      getState.mockReturnValue(buildState());

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.errors).toContain("Debes jugar una carta jugable en lugar de robar.");
    });

    test("retorna 409 cuando el juego no tiene una partida repartida", async () => {
      // Arrange
      getState.mockReturnValue(null);

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.statusCode).toBe(409);
    });

    test("retorna 403 cuando no es el turno del jugador", async () => {
      // Arrange: el turno es del jugador 2 (index 1)
      getState.mockReturnValue(buildState({ currentIndex: 1 }));

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(403);
    });

    test("retorna 409 cuando no hay cartas para robar (mazo y descarte insuficientes)", async () => {
      // Arrange: mazo vacio y descarte con solo la carta superior (no reciclable)
      getState.mockReturnValue(
        buildState({
          deck: [],
          hands: {
            1: [{ color: "blue", value: "7" }],
            2: [{ color: "green", value: "3" }],
          },
          discardPile: [{ color: "red", value: "8" }],
        })
      );

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
      expect(result.errors).toContain("No hay cartas disponibles para robar.");
    });

    test("recicla la pila de descarte como nuevo mazo cuando el mazo esta vacio", async () => {
      // Arrange: mazo vacio; descarte con 3 cartas (la ultima es la superior)
      getState.mockReturnValue(
        buildState({
          deck: [],
          hands: {
            1: [{ color: "blue", value: "7" }],
            2: [{ color: "green", value: "3" }],
          },
          discardPile: [
            { color: "yellow", value: "1" },
            { color: "green", value: "2" },
            { color: "red", value: "8" },
          ],
        })
      );

      // Act
      const result = await drawCard(1, 1);

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.discardPile).toEqual([{ color: "red", value: "8" }]); // solo queda la top card
      expect(saved.hands[1]).toHaveLength(2); // robo una carta reciclada
      expect(saved.deck).toHaveLength(1); // quedaron 1 de las 2 cartas recicladas
    });
  });

  describe("endTurn (Req. 6 - funcion pura)", () => {
    test("avanza al siguiente jugador con una carta normal", () => {
      // Arrange
      const state = threePlayerState();

      // Act
      const next = endTurn(state, { color: "red", value: "5" });

      // Assert
      expect(next.currentIndex).toBe(1);
      expect(next.direction).toBe(1); // la direccion no cambia
    });

    test("Skip salta al siguiente jugador (avanza 2)", () => {
      // Arrange
      const state = threePlayerState();

      // Act
      const next = endTurn(state, { color: "red", value: "skip" });

      // Assert
      expect(next.currentIndex).toBe(2); // 0 + 2
    });

    test("Draw Two y Wild Draw Four saltan al siguiente jugador (Gap 3)", () => {
      // Arrange
      const state = threePlayerState();

      // Act / Assert: avanza 2 (el siguiente roba y pierde el turno)
      expect(endTurn(state, { color: "red", value: "draw2" }).currentIndex).toBe(2);
      expect(endTurn(state, { color: "wild", value: "wild4" }).currentIndex).toBe(2);
    });

    test("Reverse invierte la direccion y pasa al jugador anterior", () => {
      // Arrange
      const state = threePlayerState();

      // Act
      const next = endTurn(state, { color: "red", value: "reverse" });

      // Assert
      expect(next.direction).toBe(-1);
      expect(next.currentIndex).toBe(2); // (0 - 1 + 3) % 3
    });

    test("con direccion invertida el siguiente jugador es el anterior", () => {
      // Arrange: direccion antihoraria, turno del jugador 2 (index 1)
      const state = threePlayerState({ direction: -1, currentIndex: 1 });

      // Act
      const next = endTurn(state, { color: "red", value: "5" });

      // Assert
      expect(next.currentIndex).toBe(0); // 1 - 1
    });

    test("es pura: no muta el estado de entrada", () => {
      // Arrange
      const state = threePlayerState();
      const before = JSON.stringify(state);

      // Act
      endTurn(state, { color: "red", value: "reverse" });

      // Assert
      expect(JSON.stringify(state)).toBe(before);
    });
  });

  describe("efectos Skip/Reverse integrados en playCard", () => {
    test("jugar una carta Skip salta al siguiente jugador", async () => {
      // Arrange: jugador 1 en turno con red-skip (jugable por color sobre red-5)
      getState.mockReturnValue(threePlayerState());

      // Act
      const result = await playCard(1, 1, { color: "red", value: "skip" });

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.currentIndex).toBe(2);
    });

    test("jugar una carta Reverse invierte la direccion", async () => {
      // Arrange: jugador 1 en turno con red-reverse + una carta de respaldo
      getState.mockReturnValue(
        threePlayerState({
          hands: {
            1: [
              { color: "red", value: "reverse" },
              { color: "yellow", value: "9" },
            ],
            2: [{ color: "green", value: "3" }],
            3: [{ color: "blue", value: "7" }],
          },
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "red", value: "reverse" });

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.direction).toBe(-1);
      expect(saved.currentIndex).toBe(2);
    });

    test("jugar Draw Two hace robar 2 cartas al siguiente jugador y lo salta (Gap 3)", async () => {
      // Arrange: jugador 1 juega red-draw2; el siguiente (jugador 2, index 1)
      // roba 2 y pierde el turno (el turno pasa al jugador 3).
      getState.mockReturnValue(
        threePlayerState({
          deck: [
            { color: "yellow", value: "2" },
            { color: "green", value: "4" },
          ],
          hands: {
            1: [
              { color: "red", value: "draw2" },
              { color: "yellow", value: "9" },
            ],
            2: [{ color: "green", value: "3" }],
            3: [{ color: "blue", value: "7" }],
          },
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "red", value: "draw2" });

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[2]).toHaveLength(3); // 1 original + 2 de penalidad
      expect(saved.currentIndex).toBe(2); // el jugador 2 fue saltado
      expect(saved.turnHistory.some((e) => e.type === "draw" && e.userId === 2)).toBe(true);
    });

    test("jugar Wild Draw Four hace robar 4 cartas al siguiente jugador (Gap 3)", async () => {
      // Arrange
      getState.mockReturnValue(
        threePlayerState({
          deck: [
            { color: "yellow", value: "2" },
            { color: "green", value: "4" },
            { color: "blue", value: "1" },
            { color: "red", value: "9" },
          ],
          hands: {
            1: [
              { color: "wild", value: "wild4" },
              { color: "yellow", value: "9" },
            ],
            2: [{ color: "green", value: "3" }],
            3: [{ color: "blue", value: "7" }],
          },
        })
      );

      // Act: wild4 SIEMPRE llega con chosenColor (H28 lo exige).
      const result = await playCard(1, 1, { color: "wild", value: "wild4" }, "red");

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[2]).toHaveLength(5); // 1 original + 4 de penalidad
      expect(saved.currentIndex).toBe(2);
    });
  });

  describe("efecto de direccion integrado en drawCard", () => {
    test("el robo respeta la direccion invertida (avanza al jugador anterior)", async () => {
      // Arrange: direccion antihoraria, turno del jugador 2 (index 1);
      // jugador 2 tiene green-3 (no jugable sobre red-5) -> puede robar.
      getState.mockReturnValue(
        threePlayerState({
          direction: -1,
          currentIndex: 1,
          hands: {
            1: [{ color: "red", value: "5" }],
            2: [{ color: "green", value: "3" }],
            3: [{ color: "blue", value: "7" }],
          },
        })
      );

      // Act
      const result = await drawCard(1, 2);

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.currentIndex).toBe(0); // 1 - 1
    });
  });
});
