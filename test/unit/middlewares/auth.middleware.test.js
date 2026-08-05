import { jest } from "@jest/globals";

jest.unstable_mockModule("jsonwebtoken", () => {
  const verify = jest.fn();
  return { __esModule: true, default: { verify }, verify };
});

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  isTokenBlacklisted: jest.fn(),
}));

const { verify } = await import("jsonwebtoken");
const { isTokenBlacklisted } = await import("../../../src/repositories/blacklisted-token.repository.js");
const { authenticate } = await import("../../../src/middlewares/auth.middleware.js");

const createReqRes = () => {
  const req = { headers: {} };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
  const next = jest.fn();
  return { req, res, next };
};

describe("auth.middleware", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("llama a next e inyecta req.user cuando el token es valido y no esta en blacklist", async () => {
    // Arrange
    const { req, res, next } = createReqRes();
    req.headers.authorization = "Bearer token-valido";
    verify.mockReturnValue({ userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1" });
    isTokenBlacklisted.mockResolvedValue(false);

    // Act
    await authenticate(req, res, next);

    // Assert
    expect(verify).toHaveBeenCalledWith("token-valido", expect.any(String));
    expect(isTokenBlacklisted).toHaveBeenCalledWith("token-valido");
    expect(req.user).toEqual({ userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1" });
    expect(req.token).toBe("token-valido");
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  test("retorna 401 cuando no hay header de autorizacion", async () => {
    // Arrange
    const { req, res, next } = createReqRes();

    // Act
    await authenticate(req, res, next);

    // Assert
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Token no proporcionado." });
    expect(next).not.toHaveBeenCalled();
  });

  test("retorna 401 cuando el header no es Bearer", async () => {
    // Arrange
    const { req, res, next } = createReqRes();
    req.headers.authorization = "Basic abc123";

    // Act
    await authenticate(req, res, next);

    // Assert
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Token no proporcionado." });
    expect(next).not.toHaveBeenCalled();
  });

  test("retorna 401 cuando el token esta en la blacklist", async () => {
    // Arrange
    const { req, res, next } = createReqRes();
    req.headers.authorization = "Bearer token-revocado";
    verify.mockReturnValue({ userId: 1, username: "alice", jti: "jti-1" });
    isTokenBlacklisted.mockResolvedValue(true);

    // Act
    await authenticate(req, res, next);

    // Assert
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Token invalido." });
    expect(next).not.toHaveBeenCalled();
  });

  test("retorna 401 cuando el token tiene firma invalida", async () => {
    // Arrange
    const { req, res, next } = createReqRes();
    req.headers.authorization = "Bearer token-falso";
    verify.mockImplementation(() => {
      throw new Error("invalid signature");
    });

    // Act
    await authenticate(req, res, next);

    // Assert
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Token invalido o expirado." });
    expect(next).not.toHaveBeenCalled();
  });
});
