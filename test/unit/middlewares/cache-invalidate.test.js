import request from "supertest";
import express from "express";
import { memoize } from "../../../src/middlewares/memoize.js";
import { invalidateOnWrite } from "../../../src/middlewares/cache-invalidate.js";

// Pruebas del middleware de invalidacion por escritura.
// Cuando llega un POST/PUT/DELETE exitoso, la cache se limpia para que los
// GET posteriores (p. ej. /players tras /ready) sean frescos.
const buildApp = ({ mutatingStatus = 201 } = {}) => {
  const app = express();
  const cache = memoize({ max: 50, maxAge: 60000 });
  app.use(cache);
  app.use(invalidateOnWrite(cache));

  let getCalls = 0;
  app.get("/api/valor", (_req, res) => {
    getCalls += 1;
    res.json({ valor: getCalls });
  });
  app.post("/api/valor", (_req, res) => {
    res.status(mutatingStatus).json({ ok: true });
  });
  app.put("/api/valor", (_req, res) => {
    res.json({ ok: true });
  });
  app.delete("/api/valor", (_req, res) => {
    res.status(204).send();
  });

  return { app, getCalls: () => getCalls };
};

describe("invalidateOnWrite middleware", () => {
  test("una escritura exitosa limpia la cache (el GET posterior es fresco)", async () => {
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

    // Assert: la cache se limpio -> el GET es freso
    expect(tercero.headers["x-cache"]).toBe("MISS");
    expect(tercero.body.valor).toBe(2); // el controlador se volvio a ejecutar
    expect(getCalls()).toBe(2);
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

  test("una escritura fallida (status >= 400) NO limpia la cache", async () => {
    // Arrange
    const { app, getCalls } = buildApp({ mutatingStatus: 409 });

    // Act
    await request(app).get("/api/valor"); // MISS
    await request(app).get("/api/valor"); // HIT
    await request(app).post("/api/valor"); // 409 -> no limpia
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
