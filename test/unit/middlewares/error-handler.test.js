import { jest } from "@jest/globals";
import { ForeignKeyViolationError, errorStatus } from "../../../src/errors/index.js";

// Error handler: expone `errorStatus(error)` que mapea un error a su codigo
// HTTP. Se prueba como caja negra: entrada (error) -> salida (status code).

describe("error handler (errorStatus)", () => {
  test("retorna 400 para ForeignKeyViolationError", () => {
    // Arrange
    const error = new ForeignKeyViolationError("El juego especificado no existe.");

    // Act
    const status = errorStatus(error);

    // Assert
    expect(status).toBe(400);
  });

  test("retorna 409 para SequelizeUniqueConstraintError", () => {
    // Arrange
    const error = new Error("duplicate key");
    Object.defineProperty(error, "name", { value: "SequelizeUniqueConstraintError" });

    // Act
    const status = errorStatus(error);

    // Assert
    expect(status).toBe(409);
  });

  test("retorna 400 para SequelizeValidationError", () => {
    // Arrange
    const error = new Error("notNull Violation");
    Object.defineProperty(error, "name", { value: "SequelizeValidationError" });

    // Act
    const status = errorStatus(error);

    // Assert
    expect(status).toBe(400);
  });

  test("retorna 500 para un error generico desconocido", () => {
    // Arrange
    const error = new Error("algo exploto");

    // Act
    const status = errorStatus(error);

    // Assert
    expect(status).toBe(500);
  });

  test("retorna 500 cuando el error es null/undefined", () => {
    // Act
    const status = errorStatus(null);

    // Assert
    expect(status).toBe(500);
  });
});
