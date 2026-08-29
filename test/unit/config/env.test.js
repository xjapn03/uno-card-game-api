import { parseCorsOrigins, assertSecureProductionEnv } from "../../../src/config/env.js";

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

// H24: en produccion las variables criticas son obligatorias y no pueden ser
// los defaults de desarrollo. Fuera de produccion el guard no bloquea.
describe("assertSecureProductionEnv (H24)", () => {
  const ORIGINAL_ENV = {
    NODE_ENV: process.env.NODE_ENV,
    JWT_SECRET: process.env.JWT_SECRET,
    DB_PASSWORD: process.env.DB_PASSWORD,
  };

  const setEnv = (overrides) => {
    process.env.NODE_ENV = overrides.NODE_ENV ?? "production";
    process.env.JWT_SECRET = overrides.JWT_SECRET ?? "real-secret-123";
    process.env.DB_PASSWORD = overrides.DB_PASSWORD ?? "real-password-456";
  };

  afterEach(() => {
    process.env.NODE_ENV = ORIGINAL_ENV.NODE_ENV;
    process.env.JWT_SECRET = ORIGINAL_ENV.JWT_SECRET;
    process.env.DB_PASSWORD = ORIGINAL_ENV.DB_PASSWORD;
  });

  test("no bloquea en desarrollo con los defaults", () => {
    // Arrange
    setEnv({ NODE_ENV: "development", JWT_SECRET: "dev-secret", DB_PASSWORD: "postgres" });

    // Act / Assert
    expect(() => assertSecureProductionEnv()).not.toThrow();
  });

  test("aborta en produccion sin JWT_SECRET", () => {
    // Arrange
    setEnv({ JWT_SECRET: "" });

    // Act / Assert
    expect(() => assertSecureProductionEnv()).toThrow(/JWT_SECRET es obligatorio/);
  });

  test("aborta en produccion con JWT_SECRET igual al default de desarrollo", () => {
    // Arrange
    setEnv({ JWT_SECRET: "dev-secret" });

    // Act / Assert
    expect(() => assertSecureProductionEnv()).toThrow(/JWT_SECRET es obligatorio/);
  });

  test("aborta en produccion sin DB_PASSWORD", () => {
    // Arrange
    setEnv({ DB_PASSWORD: "" });

    // Act / Assert
    expect(() => assertSecureProductionEnv()).toThrow(/DB_PASSWORD es obligatorio/);
  });

  test("aborta en produccion con DB_PASSWORD igual al default de desarrollo", () => {
    // Arrange
    setEnv({ DB_PASSWORD: "postgres" });

    // Act / Assert
    expect(() => assertSecureProductionEnv()).toThrow(/DB_PASSWORD es obligatorio/);
  });

  test("acepta secretos reales en produccion", () => {
    // Arrange
    setEnv({});

    // Act / Assert
    expect(() => assertSecureProductionEnv()).not.toThrow();
  });
});
