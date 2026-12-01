import { jest } from "@jest/globals";

// MOCKEO ESM (patron del proyecto): el service depende del CONTRATO del
// repositorio de estado (getState/saveState), no de su implementacion.
jest.unstable_mockModule("../../../src/repositories/game-state.repository.js", () => ({
  getState: jest.fn(),
  saveState: jest.fn(),
  // withGameLock: passthrough (la serializacion se prueba aparte).
  withGameLock: async (gameId, fn) => fn(),
  // appendToHistory se mockea con su implementacion real (push inmutable).
  appendToHistory: (history, entry) => [...history, entry],
}));

const { getState, saveState } =
  await import("../../../src/repositories/game-state.repository.js");
const { sayUno, challengeUno, monitorUnoCalls } = await import("../../../src/services/uno-call.service.js");

const buildState = (overrides = {}) => ({
  deck: [],
  hands: {
    1: [{ color: "red", value: "5" }],
    2: [
      { color: "green", value: "3" },
      { color: "blue", value: "7" },
    ],
  },
  playersOrder: [1, 2],
  discardPile: [{ color: "red", value: "8" }],
  turnHistory: [],
  unoCalled: {},
  currentIndex: 0,
  direction: 1,
  ...overrides,
});

describe("uno-call.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("sayUno", () => {
    test("marca unoCalled cuando al jugador le queda exactamente 1 carta", async () => {
      // Arrange: el jugador 1 tiene 1 carta
      getState.mockReturnValue(buildState());

      // Act
      const result = await sayUno(1, 1);

      // Assert
      expect(result).toEqual({ success: true, data: { message: "UNO said successfully" } });
      const saved = saveState.mock.calls[0][1];
      expect(saved.unoCalled[1]).toBe(true);
    });

    test("retorna 400 cuando al jugador le quedan mas de 1 carta", async () => {
      // Arrange: el jugador 2 tiene 2 cartas
      getState.mockReturnValue(buildState());

      // Act
      const result = await sayUno(1, 2);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("Solo puedes decir UNO cuando te queda 1 carta.");
    });

    test("retorna 400 cuando el jugador no tiene cartas", async () => {
      // Arrange: jugador sin cartas en el estado
      getState.mockReturnValue(buildState({ hands: { 1: [], 2: [] } }));

      // Act
      const result = await sayUno(1, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
    });

    test("retorna 409 cuando el juego no tiene una partida repartida", async () => {
      // Arrange
      getState.mockReturnValue(null);

      // Act
      const result = await sayUno(1, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });
  });

  describe("monitorUnoCalls (GENERADOR de monitoreo - Req. 4)", () => {
    test("detecta jugadores con 1 carta que NO dijeron UNO", () => {
      // Arrange: jugador 1 tiene 1 carta sin decir UNO; jugador 2 tiene 2;
      // jugador 3 tiene 1 carta pero ya lo dijo.
      const state = {
        playersOrder: [1, 2, 3],
        hands: {
          1: [{ color: "red", value: "5" }],
          2: [
            { color: "green", value: "3" },
            { color: "yellow", value: "1" },
          ],
          3: [{ color: "blue", value: "7" }],
        },
        unoCalled: { 3: true },
      };

      // Act
      const result = [...monitorUnoCalls(state)];

      // Assert
      expect(result).toEqual([1]);
    });

    test("no reporta jugadores con mas de 1 carta", () => {
      // Arrange
      const state = {
        playersOrder: [1, 2],
        hands: {
          1: [{ color: "red", value: "5" }, { color: "blue", value: "7" }],
          2: [{ color: "green", value: "3" }],
        },
        unoCalled: {},
      };

      // Act / Assert
      expect([...monitorUnoCalls(state)]).toEqual([2]);
    });

    test("es perezoso: corta en el primer hallazgo con .next()", () => {
      // Arrange
      const state = {
        playersOrder: [1, 2, 3],
        hands: { 1: [{ color: "red", value: "5" }], 2: [], 3: [] },
        unoCalled: {},
      };

      // Act: pedimos solo el primer resultado del generador.
      const first = monitorUnoCalls(state).next();

      // Assert
      expect(first.done).toBe(false);
      expect(first.value).toBe(1);
    });
  });

  describe("challengeUno", () => {
    test("penaliza con 2 cartas al jugador desafiado que no dijo UNO", async () => {
      // Arrange: jugador 1 desafia al jugador 2 (tiene 1 carta, no dijo UNO).
      getState.mockReturnValue(
        buildState({
          deck: [
            { color: "yellow", value: "2" },
            { color: "blue", value: "9" },
          ],
          hands: {
            1: [
              { color: "red", value: "5" },
              { color: "blue", value: "7" },
            ],
            2: [{ color: "green", value: "3" }],
          },
          unoCalled: {},
        })
      );

      // Act
      const result = await challengeUno(1, 1, 2);

      // Assert
      expect(result.success).toBe(true);
      expect(result.data.penalty_cards).toBe(2);
      const saved = saveState.mock.calls[0][1];
      expect(saved.hands[2]).toHaveLength(3); // 1 + 2 de penalidad
      expect(saved.deck).toEqual([]); // robo las 2 cartas del mazo
      expect(saved.unoCalled[2]).toBe(false); // su mano ya no tiene 1 carta
    });

    test("retorna 400 cuando el desafiado ya dijo UNO", async () => {
      // Arrange: jugador 2 dijo UNO
      getState.mockReturnValue(
        buildState({
          hands: {
            1: [{ color: "red", value: "5" }],
            2: [{ color: "green", value: "3" }],
          },
          unoCalled: { 2: true },
        })
      );

      // Act
      const result = await challengeUno(1, 1, 2);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("El jugador ya dijo UNO.");
    });

    test("retorna 400 cuando el desafiado tiene mas de 1 carta", async () => {
      // Arrange: jugador 2 tiene 2 cartas
      getState.mockReturnValue(
        buildState({
          hands: {
            1: [{ color: "red", value: "5" }],
            2: [
              { color: "green", value: "3" },
              { color: "blue", value: "7" },
            ],
          },
        })
      );

      // Act
      const result = await challengeUno(1, 1, 2);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("Solo se puede desafiar a quien tenga 1 carta.");
    });

    test("retorna 400 cuando el jugador se desafia a si mismo", async () => {
      // Arrange
      getState.mockReturnValue(buildState());

      // Act: jugador 1 se desafia a si mismo
      const result = await challengeUno(1, 1, 1);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
      expect(result.errors).toContain("No puedes desafiarte a ti mismo.");
    });

    test("retorna 400 cuando challengedUserId es invalido (validacion pura)", async () => {
      // Arrange
      getState.mockReturnValue(buildState());

      // Act
      const result = await challengeUno(1, 1, undefined);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(400);
    });

    test("retorna 409 cuando el juego no tiene una partida repartida", async () => {
      // Arrange
      getState.mockReturnValue(null);

      // Act
      const result = await challengeUno(1, 1, 2);

      // Assert
      expect(result.success).toBe(false);
      expect(result.statusCode).toBe(409);
    });
  });
});
