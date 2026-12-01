import request from "supertest";
import express from "express";
import { memoize } from "../../../src/middlewares/memoize.js";

// H1 — ORDEN DE MIDDLEWARES: autenticacion ANTES de cache.
//
// Regresion del hallazgo H1: con la cache montada a nivel de app (antes de
// `authenticate`), un HIT servia la respuesta cacheada SIN revalidar el token.
// Consecuencia: un token REVOCADO (logout -> blacklist) o EXPIRADO seguia
// recibiendo datos autenticados hasta que la entrada expirara (maxAge), un
// bypass de autenticacion.
//
// La correccion monta la cache a nivel de RUTA, DESPUES de authenticate (ver
// src/routes/stats.routes.js y src/middlewares/cache.instance.js). Este test
// reproduce ese contrato: aunque la clave de cache del token coincida, si el
// token fue revocado el request se rechaza ANTES de tocar la cache.
const buildLeaderboardApp = () => {
  const app = express();
  const cache = memoize({ max: 50, maxAge: 60000, headers: ["Authorization"] });

  // Stub de authenticate que imita el contrato real: valida el Bearer token y
  // consulta la "blacklist" (revocacion por logout). Los tokens revocados se
  // rechazan SIEMPRE, en cada request.
  const revokedTokens = new Set();
  const authenticate = (req, res, next) => {
    const header = req.get("Authorization");
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Token no proporcionado." });
    }
    if (revokedTokens.has(header)) {
      return res.status(401).json({ error: "Token invalido." });
    }
    req.user = { userId: 1, username: "alice", email: "a@b.c" };
    return next();
  };

  let leaderboardCalls = 0;
  app.get("/api/stats/leaderboard", authenticate, cache, (_req, res) => {
    leaderboardCalls += 1;
    res.json([{ username: "alice", totalScore: 100 }]);
  });

  return {
    app,
    cache,
    revoke: (token) => revokedTokens.add(token),
    calls: () => leaderboardCalls,
  };
};

describe("H1: la cache va DESPUES de authenticate (sin bypass de auth)", () => {
  const tokenA = "Bearer token-a";

  test("un token revocado recibe 401 aunque su clave ya este en cache (sin HIT)", async () => {
    // Arrange
    const { app, revoke, calls } = buildLeaderboardApp();

    // Act: request 1 con token valido -> MISS (se cachea bajo la clave del token)
    const primero = await request(app).get("/api/stats/leaderboard").set("Authorization", tokenA);
    expect(primero.status).toBe(200);
    expect(primero.headers["x-cache"]).toBe("MISS");

    // Act: request 2 con el mismo token -> HIT (cache funciona para el usuario)
    const segundo = await request(app).get("/api/stats/leaderboard").set("Authorization", tokenA);
    expect(segundo.status).toBe(200);
    expect(segundo.headers["x-cache"]).toBe("HIT");
    expect(calls()).toBe(1); // el controlador NO se re-ejecuto

    // Act: el token se REVOCA (logout). La clave de cache sigue existiendo,
    // pero authenticate corre ANTES de la cache y debe rechazar.
    revoke(tokenA);
    const tercero = await request(app).get("/api/stats/leaderboard").set("Authorization", tokenA);

    // Assert: 401, NUNCA un HIT con datos (este era el bypass de H1).
    expect(tercero.status).toBe(401);
    expect(tercero.body.error).toBe("Token invalido.");
    expect(calls()).toBe(1); // el controlador no volvio a ejecutarse (auth corto)
  });

  test("sin token, la respuesta 401 no se contamina con datos cacheados de otro usuario", async () => {
    // Arrange
    const { app } = buildLeaderboardApp();

    // Act: alice (con token) llena la cache; un request anonimo llega despues
    await request(app).get("/api/stats/leaderboard").set("Authorization", tokenA);
    const anonimo = await request(app).get("/api/stats/leaderboard");

    // Assert: el anonimo recibe 401 (auth primero), no los datos de alice.
    expect(anonimo.status).toBe(401);
    expect(anonimo.body.error).toBe("Token no proporcionado.");
  });

  test("la cache sigue dando HIT al mismo usuario autenticado (no se perdio el beneficio)", async () => {
    // Arrange
    const { app, calls } = buildLeaderboardApp();

    // Act
    await request(app).get("/api/stats/leaderboard").set("Authorization", tokenA);
    const hit = await request(app).get("/api/stats/leaderboard").set("Authorization", tokenA);

    // Assert
    expect(hit.headers["x-cache"]).toBe("HIT");
    expect(hit.status).toBe(200);
    expect(calls()).toBe(1);
  });
});
