import { jest } from "@jest/globals";
import request from "supertest";

// H27: el rate limiter de /auth/* se testea aislado: los services se mockean
// para que el 429 solo pueda venir del limiter (no de la logica de login).
// NOTA: los tests comparten la ventana del limiter (misma app/IP), por eso
// el orden importa: exitosos -> fallos -> persistencia.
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

const failedLogin = { success: false, statusCode: 401, errors: ["Credenciales invalidas."] };
const okLogin = {
  success: true,
  message: "ok",
  token: "token",
  user: { username: "alice" },
};

const loginAttempt = (password = "incorrecta") =>
  request(app).post("/api/auth/login").send({ username: "alice", password });

describe("rate limiting en /api/auth (H27)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("los flujos EXITOSOS no consumen el presupuesto (skipSuccessfulRequests)", async () => {
    // Arrange: register y login exitosos (el registro real hace auto-login,
    // ~2 requests por usuario).
    registerUser.mockResolvedValue({ success: true, message: "User registered successfully" });
    loginUser.mockResolvedValue(okLogin);

    // Act: 30 registros + 30 logins exitosos.
    for (let i = 0; i < 30; i += 1) {
      const reg = await request(app).post("/api/auth/register").send({
        username: `user_${i}`,
        email: `user_${i}@example.com`,
        password: "password123",
      });
      expect(reg.status).toBe(201);
      const log = await loginAttempt("password123");
      expect(log.status).toBe(200);
    }

    // Assert: un intento FALLIDO despues de todo eso sigue siendo 401
    // (el presupuesto solo se consume con fallos, no con exito).
    loginUser.mockResolvedValue(failedLogin);
    expect((await loginAttempt()).status).toBe(401);
  });

  test("tras 20 intentos FALLIDOS de login, el siguiente recibe 429", async () => {
    // Arrange: el servicio rechaza las credenciales (401) -> cuentan como fallo.
    // El test anterior dejo 1 fallo contado, asi que 19 completan los 20.
    loginUser.mockResolvedValue(failedLogin);

    // Act: 19 intentos fallidos (1 previo + 19 = 20 dentro del limite).
    for (let i = 0; i < 19; i += 1) {
      expect((await loginAttempt()).status).toBe(401);
    }
    expect(loginUser).toHaveBeenCalledTimes(19);

    // El siguiente intento fallido supera el limite -> 429 con shape { errors }.
    const blocked = await loginAttempt();
    expect(blocked.status).toBe(429);
    expect(Array.isArray(blocked.body.errors)).toBe(true);
    expect(loginUser).toHaveBeenCalledTimes(19); // no llega al controller
    expect(Number(blocked.headers["ratelimit-remaining"])).toBe(0);
  });

  test("el contador de fallos persiste dentro de la ventana", async () => {
    // Arrange: el test anterior dejo los 20 fallos contados (misma app/IP).
    loginUser.mockResolvedValue(failedLogin);

    // Act: un fallo mas dentro de la ventana sigue bloqueado.
    const blocked = await loginAttempt();

    // Assert: el contador no se reinicia entre requests.
    expect(blocked.status).toBe(429);
    expect(loginUser).not.toHaveBeenCalled();
  });
});
