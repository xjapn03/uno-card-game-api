import { jest } from "@jest/globals";
import request from "supertest";

// H27: el rate limiter de /auth/* se testea aislado: los services se mockean
// para que el 429 solo pueda venir del limiter (no de la logica de login).
jest.unstable_mockModule("jsonwebtoken", () => {
  const verify = jest.fn();
  return { __esModule: true, default: { verify }, verify };
});

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  isTokenBlacklisted: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/user.service.js", () => ({
  registerUser: jest.fn(),
  loginUser: jest.fn(),
  logoutUser: jest.fn(),
  getProfile: jest.fn(),
}));

const { loginUser, registerUser } = await import("../../../src/services/user.service.js");
const { app } = await import("../../../src/app.js");

describe("rate limiting en /api/auth (H27)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("login y register comparten el limite: el 21ro request recibe 429", async () => {
    // Arrange: ambos services responden exito mientras el limiter lo permita.
    registerUser.mockResolvedValue({ success: true, message: "User registered successfully" });
    loginUser.mockResolvedValue({
      success: true,
      message: "ok",
      token: "token",
      user: { username: "alice" },
    });

    // Act: 20 registros dentro del limite (todos 201).
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app).post("/api/auth/register").send({
        username: `user_${i}`,
        email: `user_${i}@example.com`,
        password: "password123",
      });
      expect(res.status).toBe(201);
    }
    expect(registerUser).toHaveBeenCalledTimes(20);

    // El 21ro request (login) supera el limite compartido -> 429 con el shape
    // { errors } de la API, sin llegar al controller.
    const blocked = await request(app).post("/api/auth/login").send({
      username: "alice",
      password: "password123",
    });
    expect(blocked.status).toBe(429);
    expect(Array.isArray(blocked.body.errors)).toBe(true);
    expect(loginUser).not.toHaveBeenCalled();
    // El encabezado estandar de rate limit queda visible para el cliente.
    expect(Number(blocked.headers["ratelimit-remaining"])).toBe(0);
  });

  test("el contador persiste dentro de la ventana (no se reinicia por request)", async () => {
    // Arrange: la ventana sigue activa tras el test anterior (misma app/IP).
    loginUser.mockResolvedValue({ success: true, message: "ok", token: "t", user: {} });

    // Act
    const res = await request(app).post("/api/auth/login").send({
      username: "alice",
      password: "password123",
    });

    // Assert: sigue bloqueado (el contador no se reinicia entre requests).
    expect(res.status).toBe(429);
    expect(loginUser).not.toHaveBeenCalled();
  });
});
