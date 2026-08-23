import { jest } from "@jest/globals";

// MOCKEO ESM (patron del proyecto): el service depende del CONTRATO del
// repositorio de estado (getState/saveState), no de su implementacion.
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
  saveState: jest.fn(),
}));

const { getState, saveState } =
  await import("../../../src/repositories/game-state.repository.js");
const { playCard } = await import("../../../src/services/turn.service.js");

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
});
