import { jest } from "@jest/globals";

// Req. 13: el error handler registra con winston (SRP) y responde el status
// via errorStatus. Se mockea el logger para verificar que se invoca.
jest.unstable_mockModule("../../../src/config/logger.js", () => ({
  logger: { error: jest.fn(), info: jest.fn(), debug: jest.fn() },
}));

const { logger } = await import("../../../src/config/logger.js");
const { errorHandler } = await import("../../../src/middlewares/error.middleware.js");

describe("error.middleware (Req. 13 - logging de errores)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("registra el error con winston y responde 500 para un error generico", () => {
    // Arrange
    const err = new Error("boom");
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    // Act
    errorHandler(err, {}, res, jest.fn());

    // Assert: logger.error recibe el mensaje estructurado y el handler el status
    expect(logger.error).toHaveBeenCalledWith(
      "Unhandled error",
      expect.objectContaining({ message: "boom", statusCode: 500, stack: expect.any(String) })
    );
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ errors: ["boom"] });
  });

  test("mapea errores de dominio al status correcto sin cambiar el contrato", () => {
    // Arrange
    const err = new Error("El juego especificado no existe.");
    Object.defineProperty(err, "name", { value: "ForeignKeyViolationError" });
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    // Act
    errorHandler(err, {}, res, jest.fn());

    // Assert
    expect(logger.error).toHaveBeenCalledWith(
      "Unhandled error",
      expect.objectContaining({ statusCode: 400 })
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test("usa mensaje por defecto cuando el error no tiene message", () => {
    // Arrange
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    // Act
    errorHandler(null, {}, res, jest.fn());

    // Assert
    expect(logger.error).toHaveBeenCalledWith(
      "Unhandled error",
      expect.objectContaining({ message: "Error interno del servidor." })
    );
    expect(res.json).toHaveBeenCalledWith({ errors: ["Error interno del servidor."] });
  });
});
