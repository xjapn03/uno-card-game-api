import { jest } from "@jest/globals";

// Pruebas de src/sockets/index.js: creacion del server de socket.io, registro
// de los handlers de juego y la AUTENTICACION por middleware (reutiliza
// verifyToken, la misma logica JWT del HTTP). Un socket no autenticado es
// rechazado (socket.io desconecta al cliente cuando next recibe un Error).
const mockIo = {
  use: jest.fn(),
  on: jest.fn(),
};

jest.unstable_mockModule("socket.io", () => ({
  Server: jest.fn(() => mockIo),
}));

jest.unstable_mockModule("jsonwebtoken", () => {
  const verify = jest.fn();
  return { __esModule: true, default: { verify }, verify };
});

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  isTokenBlacklisted: jest.fn(),
}));

jest.unstable_mockModule("../../../src/sockets/game.socket.js", () => ({
  registerGameSocketHandlers: jest.fn(),
}));

const { verify } = await import("jsonwebtoken");
const { isTokenBlacklisted } = await import("../../../src/repositories/blacklisted-token.repository.js");
const { registerGameSocketHandlers } = await import("../../../src/sockets/game.socket.js");
const { createSocketServer } = await import("../../../src/sockets/index.js");

describe("sockets/index (Req. 12 - creacion y auth)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("crea el server con socket.io y registra los handlers de juego", () => {
    // Act
    createSocketServer({});

    // Assert
    expect(registerGameSocketHandlers).toHaveBeenCalledWith(mockIo);
    expect(mockIo.use).toHaveBeenCalledTimes(1); // middleware de auth
  });

  test("rechaza conexiones sin token (socket.io desconecta al cliente)", () => {
    // Arrange
    createSocketServer({});
    const middleware = mockIo.use.mock.calls[0][0];
    const next = jest.fn();

    // Act
    middleware({ handshake: { auth: {} }, data: {} }, next);

    // Assert
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(next.mock.calls[0][0].message).toBe("Token no proporcionado.");
  });

  test("rechaza token en la blacklist (logout)", async () => {
    // Arrange
    createSocketServer({});
    const middleware = mockIo.use.mock.calls[0][0];
    verify.mockReturnValue({ userId: 1, username: "alice", email: "a@a.com", jti: "jti-1" });
    isTokenBlacklisted.mockResolvedValue(true);
    const next = jest.fn();

    // Act
    await middleware({ handshake: { auth: { token: "tok" } }, data: {} }, next);

    // Assert
    expect(next.mock.calls[0][0].message).toBe("Token invalido.");
  });

  test("rechaza token con firma invalida", async () => {
    // Arrange
    createSocketServer({});
    const middleware = mockIo.use.mock.calls[0][0];
    verify.mockImplementation(() => {
      throw new Error("invalid signature");
    });
    const next = jest.fn();

    // Act
    await middleware({ handshake: { auth: { token: "tok" } }, data: {} }, next);

    // Assert
    expect(next.mock.calls[0][0].message).toBe("Token invalido o expirado.");
  });

  test("acepta token valido e inyecta socket.data.user", async () => {
    // Arrange
    createSocketServer({});
    const middleware = mockIo.use.mock.calls[0][0];
    verify.mockReturnValue({ userId: 1, username: "alice", email: "a@a.com", jti: "jti-1" });
    isTokenBlacklisted.mockResolvedValue(false);
    const socket = { handshake: { auth: { token: "tok" } }, data: {} };
    const next = jest.fn();

    // Act
    await middleware(socket, next);

    // Assert
    expect(next).toHaveBeenCalledWith();
    expect(socket.data.user).toEqual({ userId: 1, username: "alice", email: "a@a.com" });
  });
});
