import request from "supertest";
import express from "express";
import { memoize } from "../../../src/middlewares/memoize.js";

// Pruebas de integracion del middleware Express (src/middlewares/memoize.js).
// Verifican el comportamiento HIT/MISS, la clave por URL + query, que el
// controlador no se vuelva a ejecutar en un HIT y la separacion por usuario.
const buildApp = (config, handler) => {
  const app = express();
  const cache = memoize(config);
  app.use(cache);
  app.get("/api/valor", handler);
  return { app, cache };
};

describe("memoize middleware", () => {
  test("sirve datos en cache sin volver a ejecutar el controlador", async () => {
    // Arrange
    let llamadas = 0;
    const { app } = buildApp(
      { max: 50, maxAge: 60000 },
      (req, res) => {
        llamadas += 1;
        res.json({ ok: true, valor: 123 });
      }
    );

    // Act: primera llamada (MISS) y segunda llamada (HIT)
    const primera = await request(app).get("/api/valor");
    const segunda = await request(app).get("/api/valor");

    // Assert
    expect(primera.status).toBe(200);
    expect(primera.headers["x-cache"]).toBe("MISS");
    expect(primera.body.valor).toBe(123);

    expect(segunda.headers["x-cache"]).toBe("HIT");
    expect(segunda.body.valor).toBe(123);

    // El controlador solo se ejecuto la primera vez.
    expect(llamadas).toBe(1);
  });

  test("distingue claves por query string", async () => {
    // Arrange
    let llamadas = 0;
    const { app } = buildApp(
      { max: 50, maxAge: 60000 },
      (req, res) => {
        llamadas += 1;
        res.json({ q: req.query.x });
      }
    );

    // Act
    await request(app).get("/api/valor?x=1"); // MISS
    await request(app).get("/api/valor?x=1"); // HIT (misma clave)
    await request(app).get("/api/valor?x=2"); // MISS (clave distinta)

    // Assert
    expect(llamadas).toBe(2);
  });

  test("no cachea metodos fuera de la lista permitida", async () => {
    // Arrange
    const app = express();
    app.use(memoize({ max: 50, maxAge: 60000, methods: ["GET"] }));
    let llamadas = 0;
    app.post("/api/valor", (req, res) => {
      llamadas += 1;
      res.json({ ok: true });
    });

    // Act
    await request(app).post("/api/valor");
    await request(app).post("/api/valor");

    // Assert: ambas llegaron al controlador (POST no se cachea)
    expect(llamadas).toBe(2);
  });

  test("separa las claves por header Authorization (sin fugas entre usuarios)", async () => {
    // Arrange
    let llamadas = 0;
    const { app } = buildApp(
      { max: 50, maxAge: 60000, headers: ["Authorization"] },
      (req, res) => {
        llamadas += 1;
        res.json({ user: req.get("Authorization") });
      }
    );

    // Act: mismo endpoint, dos tokens distintos -> claves distintas
    await request(app).get("/api/valor").set("Authorization", "Bearer token-a");
    await request(app).get("/api/valor").set("Authorization", "Bearer token-a"); // HIT
    await request(app).get("/api/valor").set("Authorization", "Bearer token-b"); // MISS

    // Assert: token-a solo se resolvio una vez; token-b es otro miss
    expect(llamadas).toBe(2);
  });

  test("con enabled=false el middleware no cachea (pasa directo)", async () => {
    // Arrange
    let llamadas = 0;
    const { app } = buildApp(
      { max: 50, maxAge: 60000, enabled: false },
      (req, res) => {
        llamadas += 1;
        res.json({ ok: true });
      }
    );

    // Act
    await request(app).get("/api/valor");
    await request(app).get("/api/valor");

    // Assert: el controlador se ejecuto en ambas llamadas
    expect(llamadas).toBe(2);
  });

  test("no cachea rutas excluidas (exclude)", async () => {
    // Arrange: /api/games no debe cachearse (lecturas de sesion volatiles).
    let llamadas = 0;
    const app = express();
    app.use(memoize({ max: 50, maxAge: 60000, exclude: ["/api/games"] }));
    app.get("/api/games/1/state", (req, res) => {
      llamadas += 1;
      res.json({ current_player: llamadas === 1 ? "alice" : "bob" });
    });

    // Act
    const primera = await request(app).get("/api/games/1/state");
    const segunda = await request(app).get("/api/games/1/state");

    // Assert: el controlador corre siempre; sin header X-Cache (no cachea).
    expect(primera.headers["x-cache"]).toBeUndefined();
    expect(primera.body.current_player).toBe("alice");
    expect(segunda.headers["x-cache"]).toBeUndefined();
    expect(segunda.body.current_player).toBe("bob");
    expect(llamadas).toBe(2);
  });

  test("una ruta no excluida sigue cacheandose", async () => {
    // Arrange
    let llamadas = 0;
    const app = express();
    app.use(memoize({ max: 50, maxAge: 60000, exclude: ["/api/games"] }));
    app.get("/api/cards", (req, res) => {
      llamadas += 1;
      res.json({ total: 108 });
    });

    // Act
    await request(app).get("/api/cards");
    const segunda = await request(app).get("/api/cards");

    // Assert
    expect(segunda.headers["x-cache"]).toBe("HIT");
    expect(llamadas).toBe(1);
  });

  test("expone estadisticas de la cache", async () => {
    // Arrange
    const { app, cache } = buildApp(
      { max: 50, maxAge: 60000 },
      (req, res) => res.json({ ok: true })
    );

    // Act
    await request(app).get("/api/valor"); // MISS
    await request(app).get("/api/valor"); // HIT

    // Assert
    const stats = cache.stats();
    expect(stats.hits).toBe(1);
    expect(stats.misses).toBe(1);
    expect(stats.size).toBe(1);
  });

  test("devuelve JSON correcto al servir desde la cache", async () => {
    // Arrange
    const { app } = buildApp(
      { max: 50, maxAge: 60000 },
      (req, res) => res.json({ mensaje: "hola" })
    );

    // Act
    await request(app).get("/api/valor"); // MISS
    const hit = await request(app).get("/api/valor"); // HIT

    // Assert
    expect(hit.headers["content-type"]).toMatch(/application\/json/);
    expect(hit.body.mensaje).toBe("hola");
  });

  test("cachea tambien cuando el controlador usa res.send(objeto)", async () => {
    // Arrange
    let llamadas = 0;
    const { app } = buildApp(
      { max: 50, maxAge: 60000 },
      (req, res) => {
        llamadas += 1;
        res.send({ ok: true, valor: 7 }); // Express 5: send(objeto) -> json
      }
    );

    // Act
    const primera = await request(app).get("/api/valor");
    const segunda = await request(app).get("/api/valor");

    // Assert
    expect(primera.headers["x-cache"]).toBe("MISS");
    expect(primera.body.valor).toBe(7);
    expect(segunda.headers["x-cache"]).toBe("HIT");
    expect(segunda.body.valor).toBe(7);
    expect(segunda.headers["content-type"]).toMatch(/application\/json/);
    expect(llamadas).toBe(1);
  });
});
