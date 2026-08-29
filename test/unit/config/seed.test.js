import { jest } from "@jest/globals";
import { readFileSync } from "node:fs";

// Permite alternar el entorno sin recargar el modulo (getter mutable).
let currentEnv = "test";

jest.unstable_mockModule("../../../src/config/database.js", () => ({
  sequelize: { query: jest.fn() },
}));

jest.unstable_mockModule("../../../src/config/env.js", () => ({
  env: {
    get nodeEnv() {
      return currentEnv;
    },
  },
}));

jest.unstable_mockModule("../../../src/models/index.js", () => ({
  syncModels: jest.fn(),
}));

const { sequelize } = await import("../../../src/config/database.js");
const { syncModels } = await import("../../../src/models/index.js");
const { seedDatabase } = await import("../../../src/config/seed.js");

describe("seedDatabase (H52: seed no destructivo)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.DB_RESET;
  });

  test("se omite fuera de desarrollo (nunca toca la base)", async () => {
    // Arrange
    currentEnv = "production";

    // Act
    await seedDatabase();

    // Assert
    expect(syncModels).not.toHaveBeenCalled();
    expect(sequelize.query).not.toHaveBeenCalled();
  });

  test("garantiza el esquema sin force y siembra sin truncar por defecto", async () => {
    // Arrange
    currentEnv = "development";
    sequelize.query.mockResolvedValue(undefined);

    // Act
    await seedDatabase();

    // Assert
    expect(syncModels).toHaveBeenCalledTimes(1);
    const dataSql = sequelize.query.mock.calls[0][0];
    // La seccion extraida empieza tras el marcador (lineas siguientes).
    expect(dataSql).toContain("INSERT INTO");
    expect(dataSql).toContain("ON CONFLICT DO NOTHING");
    // Sin DB_RESET el seed NUNCA trunca tablas.
    expect(dataSql).not.toContain("TRUNCATE");
    expect(sequelize.query).toHaveBeenCalledTimes(1);
  });

  test("el seed es idempotente (INSERT ... ON CONFLICT DO NOTHING en todas las tablas)", async () => {
    // Arrange
    currentEnv = "development";
    sequelize.query.mockResolvedValue(undefined);

    // Act
    await seedDatabase();

    // Assert
    const dataSql = sequelize.query.mock.calls[0][0];
    const insertCount = (dataSql.match(/INSERT INTO/g) || []).length;
    // Solo cuentan los ON CONFLICT reales (terminan en ';'), no los del comentario.
    const conflictCount = (dataSql.match(/ON CONFLICT DO NOTHING;/g) || []).length;
    expect(insertCount).toBeGreaterThan(0);
    expect(conflictCount).toBe(insertCount);
  });

  test("trunca SOLO con DB_RESET=true (reseteo explicito de desarrollo)", async () => {
    // Arrange
    currentEnv = "development";
    process.env.DB_RESET = "true";
    sequelize.query.mockResolvedValue(undefined);

    // Act
    await seedDatabase();

    // Assert
    expect(sequelize.query).toHaveBeenCalledTimes(2);
    const resetSql = sequelize.query.mock.calls[0][0];
    expect(resetSql).toContain("TRUNCATE TABLE");
    const dataSql = sequelize.query.mock.calls[1][0];
    expect(dataSql).toContain("ON CONFLICT DO NOTHING");
  });

  test("el seed.sql contiene las secciones de datos y de reset explicito", async () => {
    // Arrange: el archivo real es la fuente de verdad de seed.js.
    const sql = readFileSync(new URL("../../../docs/seed.sql", import.meta.url), "utf8");

    // Assert: ambas secciones existen y el reset queda FUERA de la seccion
    // de datos (por defecto el seed no trunca nada).
    expect(sql).toContain("SEED-RESET-START");
    expect(sql).toContain("SEED-DATA-START");
    const dataSection = sql.slice(sql.indexOf("SEED-DATA-START"));
    expect(dataSection).not.toContain("TRUNCATE");
  });
});
