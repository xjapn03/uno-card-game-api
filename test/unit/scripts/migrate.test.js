import { jest } from "@jest/globals";
import { fileURLToPath } from "node:url";

// Mocks: el runner solo usa sequelize.query + transaction y el logger.
const appliedRows = [];
const executed = [];
const inserted = [];
let failNext = false;
let lastTransaction = null;

jest.unstable_mockModule("../../../src/config/database.js", () => ({
  sequelize: {
    query: jest.fn(async (sqlOrFile, options) => {
      if (String(sqlOrFile).includes("CREATE TABLE IF NOT EXISTS schema_migrations")) {
        return [[]];
      }
      if (sqlOrFile === "SELECT name FROM schema_migrations") {
        return [appliedRows];
      }
      if (String(sqlOrFile).includes("INSERT INTO schema_migrations")) {
        inserted.push(options.replacements[0]);
        return [[]];
      }
      if (failNext) {
        failNext = false;
        throw new Error("boom");
      }
      executed.push(sqlOrFile);
      return [[]];
    }),
    transaction: jest.fn(async () => {
      lastTransaction = {
        commit: jest.fn().mockResolvedValue(),
        rollback: jest.fn().mockResolvedValue(),
      };
      return lastTransaction;
    }),
  },
}));
jest.unstable_mockModule("../../../src/config/logger.js", () => ({
  logger: { warn: jest.fn(), info: jest.fn(), error: jest.fn() },
}));

const { runMigrations } = await import("../../../scripts/migrate.js");
const { sequelize } = await import("../../../src/config/database.js");

const FIXTURES_DIR = fileURLToPath(
  new URL("../../fixtures/migrations", import.meta.url)
);

describe("scripts/migrate (runner de migraciones SQL)", () => {
  beforeEach(() => {
    appliedRows.length = 0;
    executed.length = 0;
    inserted.length = 0;
    failNext = false;
    lastTransaction = null;
    jest.clearAllMocks();
  });

  test("aplica las pendientes en orden y las registra en schema_migrations", async () => {
    // Arrange: 001 ya aplicada; 002 pendiente.
    appliedRows.push({ name: "001-first.sql" });

    // Act
    const appliedCount = await runMigrations(FIXTURES_DIR);

    // Assert
    expect(appliedCount).toBe(1);
    // La pendiente se ejecuto (contenido del archivo) y se registro.
    expect(executed).toHaveLength(1);
    expect(executed[0]).toContain("CREATE TABLE fixture_two");
    expect(inserted).toEqual(["002-second.sql"]);
    expect(lastTransaction.commit).toHaveBeenCalled();
    expect(lastTransaction.rollback).not.toHaveBeenCalled();
  });

  test("es idempotente: las migraciones ya aplicadas se omiten", async () => {
    // Arrange: ambas ya aplicadas.
    appliedRows.push({ name: "001-first.sql" }, { name: "002-second.sql" });

    // Act
    const appliedCount = await runMigrations(FIXTURES_DIR);

    // Assert: nada pendiente, ninguna ejecucion ni registro.
    expect(appliedCount).toBe(0);
    expect(executed).toEqual([]);
    expect(inserted).toEqual([]);
    expect(sequelize.transaction).not.toHaveBeenCalled();
  });

  test("si una migracion falla, hace rollback y re-lanza el error", async () => {
    // Arrange: 001 aplicada; 002 pendiente y FALLA al ejecutarse.
    appliedRows.push({ name: "001-first.sql" });
    failNext = true;

    // Act/Assert
    await expect(runMigrations(FIXTURES_DIR)).rejects.toThrow("boom");
    expect(lastTransaction.rollback).toHaveBeenCalled();
    expect(lastTransaction.commit).not.toHaveBeenCalled();
    expect(inserted).toEqual([]); // no se registro la fallida
  });
});
