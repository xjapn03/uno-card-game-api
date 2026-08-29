import { jest } from "@jest/globals";
import {
  saveState,
  getState,
  resetState,
  appendToHistory,
  removePlayerFromState,
  recordLeaver,
  hasLeft,
  expireFinishedState,
  withGameLock,
} from "../../../src/repositories/game-state.repository.js";

// Repositorio de estado mutable de la partida en curso.
// A diferencia de los demas repositorios (que hablan con Sequelize/PostgreSQL),
// este vive en MEMORIA (un Map por gameId). La decision de diseno esta
// documentada en el README: memoria + snapshot final en DB, suficiente para
// el capstone y mas simple que columnas JSONB.
describe("game-state.repository (estado en memoria)", () => {
  beforeEach(() => {
    // Aislamiento entre tests: vaciamos el "tablero" global.
    resetState();
  });

  test("getState retorna null para un juego sin estado guardado", () => {
    // Act / Assert
    expect(getState(999)).toBeNull();
  });

  test("saveState y getState persisten el estado por gameId", () => {
    // Arrange
    const state = { deck: [], hands: { 1: ["red-1"] }, discardPile: ["yellow-5"] };

    // Act
    saveState(1, state);

    // Assert
    expect(getState(1)).toBe(state);
  });

  test("los estados son independientes entre juegos (no se cruzan)", () => {
    // Arrange
    saveState(1, { hands: { 1: ["red-1"] } });
    saveState(2, { hands: { 5: ["blue-5"] } });

    // Act / Assert
    expect(getState(1)).toEqual({ hands: { 1: ["red-1"] } });
    expect(getState(2)).toEqual({ hands: { 5: ["blue-5"] } });
  });

  test("saveState sobrescribe el estado previo del mismo juego", () => {
    // Arrange
    saveState(1, { hands: { 1: ["red-1"] } });

    // Act
    saveState(1, { hands: { 1: ["green-3"] } });

    // Assert
    expect(getState(1)).toEqual({ hands: { 1: ["green-3"] } });
  });

  test("normaliza la clave: guardar con numero y leer con string (o viceversa)", () => {
    // Arrange: socket.io puede pasar el numero 2; HTTP el string "2"
    saveState(2, { hands: { 1: ["red-1"] } });

    // Act / Assert: ambas formas leen el mismo estado
    expect(getState("2")).toEqual({ hands: { 1: ["red-1"] } });
    expect(getState(2)).toEqual({ hands: { 1: ["red-1"] } });
  });

  describe("appendToHistory (push inmutable - Req. 10)", () => {
    test("agrega una entrada al final creando un array NUEVO (no muta el original)", () => {
      // Arrange
      const history = [{ type: "play", userId: 1 }];

      // Act
      const next = appendToHistory(history, { type: "draw", userId: 2 });

      // Assert
      expect(next).toEqual([
        { type: "play", userId: 1 },
        { type: "draw", userId: 2 },
      ]);
      expect(history).toHaveLength(1); // el array de entrada no se toco
    });

    test("funciona sobre un historial vacio", () => {
      // Act
      const next = appendToHistory([], { type: "deal", at: "2026-08-22T00:00:00Z" });

      // Assert
      expect(next).toEqual([{ type: "deal", at: "2026-08-22T00:00:00Z" }]);
    });
  });

  describe("removePlayerFromState (abandono - funciona pura)", () => {
    const buildState = (overrides = {}) => ({
      deck: [],
      hands: {
        1: [{ color: "red", value: "1" }],
        2: [{ color: "blue", value: "2" }],
        3: [{ color: "green", value: "3" }],
      },
      playersOrder: [1, 2, 3],
      discardPile: [{ color: "yellow", value: "5" }],
      turnHistory: [],
      unoCalled: { 2: true },
      currentIndex: 0,
      direction: 1,
      ...overrides,
    });

    test("quita al jugador del orden, de las manos y de unoCalled", () => {
      // Act
      const next = removePlayerFromState(buildState(), 2);

      // Assert
      expect(next.playersOrder).toEqual([1, 3]);
      expect(next.hands).toEqual({
        1: [{ color: "red", value: "1" }],
        3: [{ color: "green", value: "3" }],
      });
      expect(next.unoCalled).toEqual({});
    });

    test("baja currentIndex si el que se fue estaba antes del turno actual", () => {
      // Arrange: turno del jugador 3 (index 2); se va el jugador 1 (index 0)
      const state = buildState({ currentIndex: 2 });

      // Act
      const next = removePlayerFromState(state, 1);

      // Assert: ahora el jugador 3 queda en el index 1
      expect(next.playersOrder).toEqual([2, 3]);
      expect(next.currentIndex).toBe(1);
    });

    test("mantiene currentIndex si el que se fue estaba en turno (sigue el siguiente)", () => {
      // Arrange: turno del jugador 2 (index 1); se va el jugador 2
      const state = buildState({ currentIndex: 1 });

      // Act
      const next = removePlayerFromState(state, 2);

      // Assert: el index apunta al siguiente jugador que queda (el 3)
      expect(next.playersOrder).toEqual([1, 3]);
      expect(next.currentIndex).toBe(1);
      expect(next.playersOrder[next.currentIndex]).toBe(3);
    });

    test("vuelve currentIndex a 0 si no quedan jugadores", () => {
      // Act
      const next = removePlayerFromState(buildState(), 1);
      const next2 = removePlayerFromState(next, 2);
      const next3 = removePlayerFromState(next2, 3);

      // Assert
      expect(next3.playersOrder).toEqual([]);
      expect(next3.currentIndex).toBe(0);
    });

    test("es pura: no muta el estado de entrada", () => {
      // Arrange
      const state = buildState();
      const before = JSON.stringify(state);

      // Act
      removePlayerFromState(state, 2);

      // Assert
      expect(JSON.stringify(state)).toBe(before);
    });

    test("devuelve el estado sin cambios si el jugador no esta en la partida", () => {
      // Arrange
      const state = buildState();

      // Act
      const next = removePlayerFromState(state, 99);

      // Assert
      expect(next).toBe(state);
    });
  });

  describe("expiracion de partidas terminadas (H14)", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    test("saveState con status finished programa la purga tras el TTL", async () => {
      // Arrange: estado de una partida que acaba de terminar
      jest.useFakeTimers();
      saveState(1, { status: "finished", hands: {}, deck: [], discardPile: [] });

      // Act: dentro de la gracia el estado sigue disponible
      expect(getState(1)).not.toBeNull();
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);

      // Assert: pasado el TTL, el estado se purga de memoria
      expect(getState(1)).toBeNull();
    });

    test("el TTL tambien purga los leavers de la partida terminada", async () => {
      // Arrange
      jest.useFakeTimers();
      recordLeaver(1, 2);
      saveState(1, { status: "finished" });

      // Act
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);

      // Assert: el leaver ya no bloquea (la partida no vive en memoria)
      expect(hasLeft(1, 2)).toBe(false);
    });

    test("una partida en curso (no finished) NO se purga", async () => {
      // Arrange
      jest.useFakeTimers();
      saveState(1, { status: "active", hands: { 1: [] } });

      // Act: mucho despues del TTL de una partida terminada
      await jest.advanceTimersByTimeAsync(30 * 60 * 1000);

      // Assert
      expect(getState(1)).toEqual({ status: "active", hands: { 1: [] } });
    });

    test("saveState finished no duplica timers: una re-grabacion no acorta el TTL", async () => {
      // Arrange
      jest.useFakeTimers();
      saveState(1, { status: "finished" });
      // La re-grabacion del mismo estado (p. ej. flujo idempotente) no crea
      // un segundo timer que expire antes.
      saveState(1, { status: "finished", winnerId: 1 });

      // Act: pasan 10 min exactos (un solo TTL)
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);

      // Assert: se purgo exactamente una vez (sin doble expiracion visible)
      expect(getState(1)).toBeNull();
    });

    test("expireFinishedState purga estado y leavers de inmediato", () => {
      // Arrange
      saveState(1, { status: "finished", hands: { 1: [] } });
      recordLeaver(1, 2);

      // Act
      expireFinishedState(1);

      // Assert
      expect(getState(1)).toBeNull();
      expect(hasLeft(1, 2)).toBe(false);
    });

    test("expireFinishedState no afecta a otras partidas", () => {
      // Arrange
      saveState(1, { status: "finished" });
      saveState(2, { status: "active" });
      recordLeaver(2, 3);

      // Act
      expireFinishedState(1);

      // Assert
      expect(getState(2)).toEqual({ status: "active" });
      expect(hasLeft(2, 3)).toBe(true);
    });

    test("resetState cancela los timers pendientes (sin expiracion posterior)", async () => {
      // Arrange
      jest.useFakeTimers();
      saveState(1, { status: "finished" });
      resetState();

      // Act: incluso pasado el TTL, no debe purgar nada (no hay timers vivos)
      await jest.advanceTimersByTimeAsync(10 * 60 * 1000);

      // Assert: sin errores; el estado ya fue limpiado por resetState
      expect(getState(1)).toBeNull();
    });
  });

  describe("recordLeaver / hasLeft (sin re-join - memoria)", () => {
    test("registra un abandono y lo detecta por gameId + userId", () => {
      // Act
      recordLeaver(1, 2);

      // Assert
      expect(hasLeft(1, 2)).toBe(true);
      expect(hasLeft(1, 1)).toBe(false);
      expect(hasLeft(2, 2)).toBe(false);
    });

    test("es por partida: un abandono en un juego no bloquea otro juego", () => {
      // Arrange
      recordLeaver(1, 2);

      // Act / Assert
      expect(hasLeft(1, 2)).toBe(true);
      expect(hasLeft(2, 2)).toBe(false);
    });

    test("normaliza la clave (numero/string) igual que el estado", () => {
      // Arrange
      recordLeaver("5", 3);

      // Act / Assert
      expect(hasLeft(5, 3)).toBe(true);
    });

    test("resetState limpia tambien los leavers", () => {
      // Arrange
      recordLeaver(1, 2);

      // Act
      resetState();

      // Assert
      expect(hasLeft(1, 2)).toBe(false);
    });
  });

  describe("withGameLock (H30: serializa operaciones por partida)", () => {
    test("ejecuta operaciones concurrentes de la misma partida en orden FIFO", async () => {
      // Arrange: la segunda operacion llega mientras la primera esta en vuelo.
      const order = [];
      const first = withGameLock(1, async () => {
        order.push("a-start");
        await new Promise((resolve) => setTimeout(resolve, 15));
        order.push("a-end");
      });
      const second = withGameLock(1, async () => {
        order.push("b");
      });

      // Act
      await Promise.all([first, second]);

      // Assert: la segunda espero a que la primera terminara.
      expect(order).toEqual(["a-start", "a-end", "b"]);
    });

    test("una operacion que falla no rompe la cadena del lock", async () => {
      // Arrange
      const order = [];
      const failing = withGameLock(1, async () => {
        order.push("fail");
        throw new Error("boom");
      });
      const after = withGameLock(1, async () => {
        order.push("ok");
      });

      // Act / Assert: el error llega al llamador y la siguiente operacion corre.
      await expect(failing).rejects.toThrow("boom");
      await after;
      expect(order).toEqual(["fail", "ok"]);
    });

    test("los locks son independientes entre partidas", async () => {
      // Arrange: la partida 1 bloqueada no bloquea la 2.
      const order = [];
      const slow = withGameLock(1, async () => {
        order.push("g1-start");
        await new Promise((resolve) => setTimeout(resolve, 15));
        order.push("g1-end");
      });
      const other = withGameLock(2, async () => {
        order.push("g2");
      });

      // Act
      await Promise.all([slow, other]);

      // Assert: g2 corre sin esperar a g1.
      expect(order).toEqual(["g1-start", "g2", "g1-end"]);
    });

    test("el lock se libera al terminar (operaciones posteriores corren directo)", async () => {
      // Arrange
      await withGameLock(1, async () => {});

      // Act: sin operaciones pendientes, la siguiente no debe encolarse.
      let ran = false;
      await withGameLock(1, async () => {
        ran = true;
      });

      // Assert
      expect(ran).toBe(true);
    });
  });
});
