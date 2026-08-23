import { jest } from "@jest/globals";

// MOCKEO ESM (patron del proyecto): el service depende del CONTRATO del
// repositorio de estado (getState/saveState), no de su implementacion.
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
  saveState: jest.fn(),
}));

const { getState, saveState } =
  await import("../../../src/repositories/game-state.repository.js");
const {
  playCard,
  drawCard,
  findPlayableCards,
  hasPlayableCard,
} = await import("../../../src/services/turn.service.js");

// Fabrica un estado de partida realista (misma forma que crea deck.service en
// el reparto): jugadores 1 y 2, el turno empieza en el jugador 1 (index 0).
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
  ...overrides,
});

describe("turn.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("playCard", () => {
    test("juega una carta valida: la saca de la mano, la agrega al descarte y avanza el turno", async () => {
      // Arrange
      getState.mockReturnValue(buildState());

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result).toEqual({ success: true, data: { message: "Card played successfully" } });
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[1]).toHaveLength(1); // la carta ya no esta en la mano
      expect(saved.hands[1]).not.toContainEqual({ color: "red", value: "5" });
      expect(saved.discardPile.at(-1)).toEqual({ color: "red", value: "5" }); // nueva carta superior
      expect(saved.currentIndex).toBe(1); // el turno pasa al jugador 2
    });

    test("resetea unoCalled del jugador tras jugar (ya no tiene 1 carta)", async () => {
      // Arrange: jugador 1 habia dicho UNO (mano de 1 carta) y juega su carta
      getState.mockReturnValue(
        buildState({
          hands: { 1: [{ color: "red", value: "5" }], 2: [{ color: "green", value: "3" }] },
          unoCalled: { 1: true },
        })
      );

      // Act
      const result = await playCard(1, 1, { color: "red", value: "5" });

      // Assert
      expect(result.success).toBe(true);
      const saved = saveState.mock.calls[0][1];
      expect(saved.unoCalled[1]).toBe(false);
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

    test("resetea unoCalled del jugador tras robar (la mano vuelve a >1 carta)", async () => {
      // Arrange: jugador 1 habia dicho UNO (1 carta) y ahora roba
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
});
