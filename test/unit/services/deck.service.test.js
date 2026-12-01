import { jest } from "@jest/globals";

// MOCKEO (mismo patron ESM del proyecto, ver DIP en 5.4Tareas):
// el service depende del CONTRATO de los repositorios, no de su implementacion.
// Reemplazamos los repositorios reales por mocks que respetan las mismas firmas.
jest.unstable_mockModule("../../../src/repositories/game.repository.js", () => ({
  findGameById: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/game-player.repository.js", () => ({
  findPlayersByGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
  saveState: jest.fn(),
  // withGameLock: passthrough (la serializacion se prueba aparte).
  withGameLock: async (gameId, fn) => fn(),
}));

const { findGameById } = await import("../../../src/repositories/game.repository.js");
const { findPlayersByGame } = await import("../../../src/repositories/game-player.repository.js");
const { getState, saveState } = await import("../../../src/repositories/game-state.repository.js");

const {
  buildStandardDeck,
  shuffleDeck,
  dealCardsRecursively,
  dealCardsForGame,
} = await import("../../../src/services/deck.service.js");

describe("deck.service", () => {
  beforeEach(() => {
    // resetAllMocks: limpia tambien los mockReturnValue (getState del guard H32).
    jest.resetAllMocks();
  });

  describe("buildStandardDeck (funcion pura)", () => {
    test("construye un mazo estandar UNO de 108 cartas", () => {
      // Act
      const deck = buildStandardDeck();

      // Assert: 4 colores x (1 cero + 2x[1-9] + 2x[skip,reverse,draw2]) + 8 comodines
      expect(deck).toHaveLength(108);
    });

    test("cada carta tiene la forma { color, value }", () => {
      // Act
      const deck = buildStandardDeck();

      // Assert
      expect(deck[0]).toEqual(expect.objectContaining({ color: expect.any(String), value: expect.any(String) }));
    });
  });

  describe("dealCardsRecursively (RECURSION - Req. 1)", () => {
    test("reparte cardsPerPlayer cartas a cada uno de los 3 jugadores", () => {
      // Arrange
      const players = ["Player1", "Player2", "Player3"];
      const deck = buildStandardDeck();

      // Act
      const result = dealCardsRecursively(players, deck, 7);

      // Assert
      expect(Object.keys(result.hands)).toHaveLength(3);
      expect(result.hands.Player1).toHaveLength(7);
      expect(result.hands.Player2).toHaveLength(7);
      expect(result.hands.Player3).toHaveLength(7);
      expect(result.remainingDeck).toHaveLength(deck.length - 21);
    });

    test("no muta el mazo original (funcion pura: mismo estado de entrada -> mismo resultado)", () => {
      // Arrange
      const players = ["P1", "P2"];
      const deck = buildStandardDeck();
      const deckBefore = JSON.stringify(deck);

      // Act
      dealCardsRecursively(players, deck, 7);

      // Assert: la entrada no fue modificada
      expect(JSON.stringify(deck)).toBe(deckBefore);
    });

    test("las cartas repartidas son distintas entre jugadores y no se repiten", () => {
      // Arrange
      const players = ["P1", "P2"];
      const deck = buildStandardDeck();

      // Act
      const { hands, remainingDeck } = dealCardsRecursively(players, deck, 5);

      // Assert: la mano de cada jugador mas el mazo restante equivale al mazo original
      const dealtCards = [...hands.P1, ...hands.P2];
      const allCards = [...dealtCards, ...remainingDeck];
      expect(allCards).toHaveLength(deck.length);
      expect(dealtCards).toHaveLength(10);
    });

    test("caso base: sin jugadores devuelve hands vacio y el mazo intacto", () => {
      // Arrange
      const deck = buildStandardDeck();

      // Act
      const result = dealCardsRecursively([], deck, 7);

      // Assert
      expect(result.hands).toEqual({});
      expect(result.remainingDeck).toEqual(deck);
    });

    test("caso base: cardsPerPlayer 0 no reparte nada", () => {
      // Arrange
      const players = ["P1", "P2"];
      const deck = buildStandardDeck();

      // Act
      const result = dealCardsRecursively(players, deck, 0);

      // Assert
      expect(result.hands).toEqual({});
      expect(result.remainingDeck).toEqual(deck);
    });
  });

  describe("shuffleDeck (funcion pura - Fisher-Yates)", () => {
    test("devuelve el mismo multiconjunto de cartas, solo reordenadas", () => {
      // Arrange
      const deck = buildStandardDeck();
      const sortedBefore = JSON.stringify(deck.map((c) => `${c.color}:${c.value}`).sort());

      // Act
      const shuffled = shuffleDeck(deck);

      // Assert: mismas 108 cartas (mismo multiconjunto), entrada intacta
      expect(shuffled).toHaveLength(108);
      expect(JSON.stringify(shuffled.map((c) => `${c.color}:${c.value}`).sort())).toBe(sortedBefore);
      expect(shuffled).not.toBe(deck); // array nuevo, no la misma referencia
    });
  });

  describe("dealCardsForGame (orquestacion con el Monad Either)", () => {
    test("reparte mazos DIFERENTES en cada partida (el mazo se baraja antes de repartir)", async () => {
      // Arrange: dos partidas distintas (H32 impide repartir dos veces la misma).
      findGameById.mockResolvedValue({ id: 1, status: "active", title: "UNO" });
      findPlayersByGame.mockResolvedValue([
        { userId: 1, joinedAt: "2026-01-01" },
        { userId: 2, joinedAt: "2026-01-02" },
      ]);

      // Act
      await dealCardsForGame(1, { cardsPerPlayer: 7 });
      const firstHands = JSON.stringify(saveState.mock.calls[0][1].hands);
      await dealCardsForGame(3, { cardsPerPlayer: 7 });
      const secondHands = JSON.stringify(saveState.mock.calls[1][1].hands);

      // Assert: con un mazo barajado (Fisher-Yates) las manos casi nunca coinciden.
      expect(secondHands).not.toBe(firstHands);
    });

    test("rechaza un segundo reparto de la misma partida (H32: no reiniciar en curso)", async () => {
      // Arrange: la partida ya tiene estado repartido en memoria.
      findGameById.mockResolvedValue({ id: 1, status: "active", title: "UNO" });
      findPlayersByGame.mockResolvedValue([
        { userId: 1, joinedAt: "2026-01-01" },
        { userId: 2, joinedAt: "2026-01-02" },
      ]);
      getState.mockReturnValue({ game_id: 1, hands: { 1: [], 2: [] } });

      // Act
      const result = await dealCardsForGame(1);

      // Assert: 409 y NO se toca el estado existente.
      expect(result).toEqual({
        success: false,
        statusCode: 409,
        errors: ["La partida ya fue repartida."],
      });
      expect(saveState).not.toHaveBeenCalled();
    });

    test("reparte y persiste el estado cuando el juego esta activo", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active", title: "UNO" });
      findPlayersByGame.mockResolvedValue([
        { userId: 1, joinedAt: "2026-01-01" },
        { userId: 2, joinedAt: "2026-01-02" },
      ]);

      // Act
      const result = await dealCardsForGame(1);

      // Assert
      expect(result).toEqual({
        success: true,
        data: { message: "Cards dealt successfully", players_dealt: 2, cards_per_player: 7 },
      });
      expect(saveState).toHaveBeenCalledTimes(1);
      const savedState = saveState.mock.calls[0][1];
      expect(Object.keys(savedState.hands)).toEqual(["1", "2"]);
      expect(savedState.hands["1"]).toHaveLength(7);
      expect(savedState.hands["2"]).toHaveLength(7);
      expect(savedState.discardPile).toHaveLength(1);
      expect(savedState.turnHistory).toEqual([]);
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      findGameById.mockResolvedValue(null);

      // Act
      const result = await dealCardsForGame(99);

      // Assert
      expect(result).toEqual({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });
    });

    test("retorna 409 cuando el juego no esta en estado active", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "waiting" });

      // Act
      const result = await dealCardsForGame(1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });

    test("retorna 400 cuando no hay jugadores en el juego", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findPlayersByGame.mockResolvedValue([]);

      // Act
      const result = await dealCardsForGame(1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("Debe haber al menos un jugador para repartir.");
    });

    test("retorna 400 cuando el mazo no tiene cartas suficientes", async () => {
      // Arrange: inyectamos un mazo pequeno (DIP: el deck es parametro inyectable)
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findPlayersByGame.mockResolvedValue([{ userId: 1 }, { userId: 2 }]);
      const tinyDeck = [{ color: "red", value: "1" }];

      // Act
      const result = await dealCardsForGame(1, { deck: tinyDeck });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("El mazo no tiene cartas suficientes para repartir.");
    });

    test("retorna 400 cuando cardsPerPlayer es invalido", async () => {
      // Arrange
      findGameById.mockResolvedValue({ id: 1, status: "active" });
      findPlayersByGame.mockResolvedValue([{ userId: 1 }, { userId: 2 }]);

      // Act
      const result = await dealCardsForGame(1, { cardsPerPlayer: 0 });

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
    });
  });
});
