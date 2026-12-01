import { jest } from "@jest/globals";
import { createCache, pipe } from "../../../src/middlewares/cache.js";

// Pruebas unitarias del nucleo de cache (src/middlewares/cache.js).
// Cubren: expiracion por maxAge, reinicio en acceso, limite de tamano y
// politica LRU, usando timers falsos para no esperar en tiempo real.
describe("cache (createCache)", () => {
  // Timers falsos: Date.now() es controlado por jest.advanceTimersByTime().
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("guarda y recupera un valor", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });

    // Act
    cache.set("a", 42);

    // Assert
    expect(cache.get("a")).toBe(42);
  });

  test("retorna undefined para una clave inexistente", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });

    // Act / Assert
    expect(cache.get("no-existe")).toBeUndefined();
  });

  test("invalida una entrada despues de maxAge", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });
    cache.set("a", "valor");

    // Act
    jest.advanceTimersByTime(1001); // ya paso 1 segundo

    // Assert
    expect(cache.get("a")).toBeUndefined();
    expect(cache.count()).toBe(0); // el acumulador tambien se descuenta
  });

  test("reinicia la expiracion en accesos subsecuentes", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });
    cache.set("a", "valor");

    // Act: a 100 ms de expirar... el acceso renueva
    jest.advanceTimersByTime(900);
    expect(cache.get("a")).toBe("valor");

    // ...de nuevo a 100 ms de expirar
    jest.advanceTimersByTime(900);
    expect(cache.get("a")).toBe("valor");

    // Ahora si paso el nuevo maxAge
    jest.advanceTimersByTime(1001);

    // Assert
    expect(cache.get("a")).toBeUndefined();
  });

  test("aplica la politica LRU al alcanzar el limite maximo", () => {
    // Arrange
    const cache = createCache({ max: 3, maxAge: 60000 });

    cache.set("a", 1);
    jest.advanceTimersByTime(10);
    cache.set("b", 2);
    jest.advanceTimersByTime(10);
    cache.set("c", 3);
    jest.advanceTimersByTime(10);
    cache.get("a"); // 'a' pasa a ser la mas recientemente usada
    jest.advanceTimersByTime(10);

    // Act: excede max=3 -> se expulsa la menos usada ('b')
    cache.set("d", 4);

    // Assert
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
    expect(cache.get("d")).toBe(4);
    expect(cache.get("b")).toBeUndefined(); // 'b' fue expulsada por LRU
    expect(cache.count()).toBe(3);
  });

  test("nunca supera el tamano maximo configurado", () => {
    // Arrange
    const cache = createCache({ max: 3, maxAge: 60000 });

    // Act
    for (let i = 0; i < 10; i++) cache.set(`k${i}`, i);

    // Assert
    expect(cache.count()).toBe(3);
  });

  test("rastrea aciertos y fallos con acumuladores", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 60000 });
    cache.set("a", 1);

    // Act
    cache.get("a"); // hit
    cache.get("a"); // hit
    cache.get("x"); // miss

    // Assert
    const stats = cache.stats();
    expect(stats.hits).toBe(2);
    expect(stats.misses).toBe(1);
  });

  test("pipe compone funciones de izquierda a derecha", () => {
    // Arrange
    const sumarUno = (n) => n + 1;
    const duplicar = (n) => n * 2;

    // Act / Assert: (2 + 1) * 2
    expect(pipe(sumarUno, duplicar)(2)).toBe(6);
  });

  test("prune elimina todas las entradas expiradas", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });
    cache.set("a", 1);
    cache.set("b", 2);

    // Act: 'a' se renueva a los 900 ms, 'b' expira a los 1000 ms
    jest.advanceTimersByTime(900);
    cache.get("a"); // renueva 'a': expiresAt = 1900
    jest.advanceTimersByTime(200); // t=1100: 'b' expiro, 'a' sigue vigente
    cache.prune();

    // Assert
    expect(cache.get("a")).toBe(1);
    expect(cache.get("b")).toBeUndefined();
  });

  test("set sobre una clave existente actualiza valor y reinicia expiracion", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });
    cache.set("a", 1);

    // Act: se sobreescribe y se renueva la expiracion
    jest.advanceTimersByTime(900);
    cache.set("a", 999);
    jest.advanceTimersByTime(900);

    // Assert: el nuevo valor sigue vigente gracias al reinicio
    expect(cache.get("a")).toBe(999);
  });

  test("clear vacia por completo el almacen", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 1000 });
    cache.set("a", 1);
    cache.set("b", 2);

    // Act
    cache.clear();

    // Assert
    expect(cache.count()).toBe(0);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")).toBeUndefined();
    expect(cache.stats().size).toBe(0);
  });

  test("invalidatePrefix elimina SOLO las claves que contienen el prefijo (H3)", () => {
    // Arrange: claves reales de la app: "GET:/api/stats/leaderboard#Authorization=..."
    const cache = createCache({ max: 10, maxAge: 60000 });
    cache.set("GET:/api/stats/leaderboard#Authorization=Bearer a", { rows: [1] });
    cache.set("GET:/api/stats/leaderboard#Authorization=Bearer b", { rows: [2] });
    cache.set("GET:/api/scores", { rows: [3] });

    // Act: invalida solo el leaderboard (todas las variantes de usuario)
    cache.invalidatePrefix("/api/stats/leaderboard");

    // Assert
    expect(cache.count()).toBe(1);
    expect(cache.get("GET:/api/stats/leaderboard#Authorization=Bearer a")).toBeUndefined();
    expect(cache.get("GET:/api/stats/leaderboard#Authorization=Bearer b")).toBeUndefined();
    expect(cache.get("GET:/api/scores")).toEqual({ rows: [3] }); // intacta
  });

  test("invalidatePrefix con un prefijo sin coincidencias no borra nada", () => {
    // Arrange
    const cache = createCache({ max: 10, maxAge: 60000 });
    cache.set("GET:/api/players", { rows: [1] });

    // Act
    cache.invalidatePrefix("/api/no-existe");

    // Assert
    expect(cache.count()).toBe(1);
  });
});
