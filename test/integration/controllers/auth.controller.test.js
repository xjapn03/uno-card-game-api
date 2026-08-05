import { jest } from "@jest/globals";
import request from "supertest";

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

const { verify } = await import("jsonwebtoken");
const { isTokenBlacklisted } = await import("../../../src/repositories/blacklisted-token.repository.js");
const { registerUser, loginUser, logoutUser, getProfile } =
  await import("../../../src/services/user.service.js");
const { app } = await import("../../../src/app.js");

describe("auth.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/auth/register", () => {
    test("retorna 201 con message de exito cuando los datos son validos", async () => {
      // Arrange
      registerUser.mockResolvedValue({ success: true, message: "User registered successfully" });

      // Act
      const response = await request(app).post("/api/auth/register").send({
        username: "example_user",
        email: "example@example.com",
        password: "password123",
      });

      // Assert
      expect(registerUser).toHaveBeenCalledWith({
        username: "example_user",
        email: "example@example.com",
        password: "password123",
      });
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ message: "User registered successfully" });
    });

    test("retorna 400 cuando los datos de validacion fallan", async () => {
      // Arrange
      registerUser.mockResolvedValue({ success: false, errors: ["El email debe ser un correo valido."] });

      // Act
      const response = await request(app).post("/api/auth/register").send({
        username: "example_user",
        email: "no-es-correo",
        password: "password123",
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El email debe ser un correo valido.");
    });

    test("retorna 409 cuando el usuario ya existe", async () => {
      // Arrange
      registerUser.mockResolvedValue({ success: false, errors: ["El nombre de usuario ya esta registrado."] });

      // Act
      const response = await request(app).post("/api/auth/register").send({
        username: "example_user",
        email: "example@example.com",
        password: "password123",
      });

      // Assert
      expect(response.status).toBe(409);
      expect(response.body.errors).toContain("El nombre de usuario ya esta registrado.");
    });
  });

  describe("POST /api/auth/login", () => {
    test("retorna 200 con access_token cuando las credenciales son validas", async () => {
      // Arrange
      loginUser.mockResolvedValue({ success: true, data: { access_token: "token-fake" } });

      // Act
      const response = await request(app).post("/api/auth/login").send({
        username: "example_user",
        password: "password123",
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ access_token: "token-fake" });
    });

    test("retorna 401 cuando las credenciales son invalidas", async () => {
      // Arrange
      loginUser.mockResolvedValue({ success: false, errors: ["Invalid credentials"] });

      // Act
      const response = await request(app).post("/api/auth/login").send({
        username: "example_user",
        password: "wrong-password",
      });

      // Assert
      expect(response.status).toBe(401);
      expect(response.body.errors).toContain("Invalid credentials");
    });
  });

  describe("POST /api/auth/logout", () => {
    test("retorna 200 con message de exito cuando el token es valido", async () => {
      // Arrange
      verify.mockReturnValue({ userId: 1, username: "example_user", email: "example@example.com", jti: "jti-1", exp: 1800000000 });
      isTokenBlacklisted.mockResolvedValue(false);
      logoutUser.mockResolvedValue({ success: true, message: "User logged out successfully" });

      // Act
      const response = await request(app)
        .post("/api/auth/logout")
        .set("Authorization", "Bearer token-valido");

      // Assert
      expect(logoutUser).toHaveBeenCalledWith(
        "token-valido",
        new Date(1800000000 * 1000)
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "User logged out successfully" });
    });

    test("retorna 401 cuando no se envia token", async () => {
      // Act
      const response = await request(app).post("/api/auth/logout");

      // Assert
      expect(response.status).toBe(401);
    });
  });

  describe("GET /api/auth/profile", () => {
    test("retorna 200 con el perfil del usuario", async () => {
      // Arrange
      verify.mockReturnValue({ userId: 1, username: "example_user", email: "example@example.com", jti: "jti-1", exp: 1800000000 });
      isTokenBlacklisted.mockResolvedValue(false);
      getProfile.mockResolvedValue({
        success: true,
        data: { username: "example_user", email: "example@example.com" },
      });

      // Act
      const response = await request(app)
        .get("/api/auth/profile")
        .set("Authorization", "Bearer token-valido");

      // Assert
      expect(getProfile).toHaveBeenCalledWith(1);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ username: "example_user", email: "example@example.com" });
    });

    test("retorna 404 cuando el usuario no existe", async () => {
      // Arrange
      verify.mockReturnValue({ userId: 99, username: "ghost", email: "ghost@example.com", jti: "jti-1", exp: 1800000000 });
      isTokenBlacklisted.mockResolvedValue(false);
      getProfile.mockResolvedValue({ success: false, errors: ["User not found"] });

      // Act
      const response = await request(app)
        .get("/api/auth/profile")
        .set("Authorization", "Bearer token-valido");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("User not found");
    });

    test("retorna 401 cuando el token esta en la blacklist", async () => {
      // Arrange
      verify.mockReturnValue({ userId: 1, username: "example_user", email: "example@example.com", jti: "jti-1", exp: 1800000000 });
      isTokenBlacklisted.mockResolvedValue(true);

      // Act
      const response = await request(app)
        .get("/api/auth/profile")
        .set("Authorization", "Bearer token-revocado");

      // Assert
      expect(response.status).toBe(401);
    });
  });
});
