import request from "supertest";
import { app } from "../../../src/app.js";

// H26: helmet activa los encabezados de seguridad por defecto en TODAS las
// respuestas de la API (defensa en profundidad, no solo nginx).
describe("encabezados de seguridad (H26 - helmet)", () => {
  test("las respuestas incluyen CSP, nosniff y frame-options", async () => {
    // Act
    const res = await request(app).get("/health");

    // Assert
    expect(res.status).toBe(200);
    expect(res.headers["content-security-policy"]).toBeDefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
    // X-Powered-By sigue oculto (ademas de app.disable).
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  test("los encabezados de seguridad aplican tambien a las rutas /api", async () => {
    // Act: una ruta real (404 de una ruta inexistente sigue pasando por helmet)
    const res = await request(app).get("/api/esta-ruta-no-existe");

    // Assert
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toBeDefined();
  });
});
