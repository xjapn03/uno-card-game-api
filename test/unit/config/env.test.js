import { parseCorsOrigins } from "../../../src/config/env.js";

// Pruebas del parseo de CORS_ORIGIN: permite una lista separada por comas
// (p. ej. localhost + IP de red local) para probar desde mobile/dispositivos.
describe("parseCorsOrigins", () => {
  test("sin valor devuelve el comodin '*'", () => {
    // Act/Assert
    expect(parseCorsOrigins(undefined)).toBe("*");
    expect(parseCorsOrigins("")).toBe("*");
  });

  test("un solo origen se devuelve como string", () => {
    // Act/Assert
    expect(parseCorsOrigins("http://localhost:5173")).toBe("http://localhost:5173");
  });

  test("varios origenes separados por coma se devuelven como array", () => {
    // Act
    const result = parseCorsOrigins("http://localhost:5173, http://192.168.1.11:5173");

    // Assert
    expect(result).toEqual(["http://localhost:5173", "http://192.168.1.11:5173"]);
  });
});
