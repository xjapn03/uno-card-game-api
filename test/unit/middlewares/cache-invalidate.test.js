import request from "supertest";
import express from "express";
import { memoize } from "../../../src/middlewares/memoize.js";
import { invalidateOnWrite } from "../../../src/middlewares/cache-invalidate.js";

// Pruebas del middleware de invalidacion por escritura (H3: selectiva por
// prefijo, no clear global). Cuando llega un POST/PUT/DELETE exitoso en una
// ruta mapeada, se invalidan SOLO las claves de los prefijos afectados.
const buildApp = ({ mutatingStatus = 201 } = {}) => {
  const app = express();
  const cache = memoize({ max: 50, maxAge: 60000 });
  app.use(cache);
  // Mapeo de ejemplo: una escritura en /api/valor invalida las claves
  // /api/valor y /api/stats/leaderboard (como hace la app real con /scores).
  app.use(
    invalidateOnWrite(cache, {
      scopes: { "/api/valor": ["/api/valor", "/api/stats/leaderboard"] },
    })
  );

  let getCalls = 0;
  let leaderboardCalls = 0;
  app.get("/api/valor", (_req, res) => {
    getCalls += 1;
    res.json({ valor: getCalls });
  });
  app.get("/api/stats/leaderboard", (_req, res) => {
    leaderboardCalls += 1;
    res.json([{ totalScore: leaderboardCalls }]);
  });
  app.get("/api/otro", (_req, res) => {
    res.json({ ok: true });
  });
  app.post("/api/valor", (_req, res) => {
    res.status(mutatingStatus).json({ ok: true });
  });
  app.post("/api/auth/login", (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.put("/api/valor", (_req, res) => {
    res.json({ ok: true });
  });
  app.delete("/api/valor", (_req, res) => {
    res.status(204).send();
  });

  return { app, cache, getCalls: () => getCalls, leaderboardCalls: () => leaderboardCalls };
};

describe("invalidateOnWrite middleware (H3: invalidacion selectiva)", () => {
  test("una escritura exitosa invalida SOLO los prefijos mapeados (no toda la cache)", async () => {
    // Arrange
    const { app, getCalls } = buildApp();

    // Act: dos GET (MISS + HIT) y luego un POST
    const primero = await request(app).get("/api/valor");
    const segundo = await request(app).get("/api/valor");
    await request(app).post("/api/valor");

    // Assert (pre-POST): la cache sirvio ambos GET
    expect(primero.headers["x-cache"]).toBe("MISS");
    expect(segundo.headers["x-cache"]).toBe("HIT");
    expect(getCalls()).toBe(1); // el controlador solo se ejecuto una vez

    // Act: GET despues de la escritura
    const tercero = await request(app).get("/api/valor");

    // Assert: la clave de /api/valor se invalido -> el GET es fresco
    expect(tercero.headers["x-cache"]).toBe("MISS");
    expect(tercero.body.valor).toBe(2); // el controlador se volvio a ejecutar
    expect(getCalls()).toBe(2);
  });

  test("la escritura en un prefijo mapeado tambien invalida el leaderboard (H2)", async () => {
    // Arrange
    const { app, leaderboardCalls } = buildApp();

    // Act: leaderboard cacheado, luego una escritura que lo afecta
    await request(app).get("/api/stats/leaderboard"); // MISS
    await request(app).get("/api/stats/leaderboard"); // HIT
    await request(app).post("/api/valor");
    const trasEscritura = await request(app).get("/api/stats/leaderboard");

    // Assert: el leaderboard quedo stale invalidado -> fresco de nuevo
    expect(trasEscritura.headers["x-cache"]).toBe("MISS");
    expect(leaderboardCalls()).toBe(2);
  });

  test("una escritura en una ruta SIN mapeo NO toca la cache (sin clear global)", async () => {
    // Arrange
    const { app, getCalls } = buildApp();

    // Act: /api/valor cacheado; luego POST en /api/auth/login (ruta sin mapeo)
    await request(app).get("/api/valor"); // MISS
    await request(app).get("/api/valor"); // HIT
    await request(app).post("/api/auth/login"); // 200, pero sin scope -> no invalida
    const tercero = await request(app).get("/api/valor");

    // Assert: la cache de /api/valor sigue intacta (HIT, sin clear global)
    expect(tercero.headers["x-cache"]).toBe("HIT");
    expect(getCalls()).toBe(1);
  });

  test("sin escrituras, el GET repetido sigue siendo HIT", async () => {
    // Arrange
    const { app, getCalls } = buildApp();

    // Act
    await request(app).get("/api/valor");
    await request(app).get("/api/valor");
    await request(app).get("/api/valor");

    // Assert
    expect(getCalls()).toBe(1);
  });

  test("una escritura fallida (status >= 400) NO invalida la cache", async () => {
    // Arrange
    const { app, getCalls } = buildApp({ mutatingStatus: 409 });

    // Act
    await request(app).get("/api/valor"); // MISS
    await request(app).get("/api/valor"); // HIT
    await request(app).post("/api/valor"); // 409 -> no invalida
    const tercero = await request(app).get("/api/valor");

    // Assert: sigue sirviendo cache
    expect(tercero.headers["x-cache"]).toBe("HIT");
    expect(getCalls()).toBe(1);
  });

  test("PUT y DELETE tambien invalidan la cache", async () => {
    // Arrange
    const { app, getCalls } = buildApp();

    // Act
    await request(app).get("/api/valor"); // MISS
    await request(app).get("/api/valor"); // HIT
    await request(app).put("/api/valor");
    const trasPut = await request(app).get("/api/valor");
    await request(app).delete("/api/valor");
    const trasDelete = await request(app).get("/api/valor");

    // Assert
    expect(trasPut.headers["x-cache"]).toBe("MISS");
    expect(trasDelete.headers["x-cache"]).toBe("MISS");
    expect(getCalls()).toBe(3);
  });
});
