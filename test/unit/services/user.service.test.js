import { jest } from "@jest/globals";

jest.unstable_mockModule("bcryptjs", () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.unstable_mockModule("jsonwebtoken", () => {
  const sign = jest.fn();
  return { __esModule: true, default: { sign }, sign };
});

jest.unstable_mockModule("node:crypto", () => ({
  randomUUID: jest.fn(() => "jti-123"),
}));

jest.unstable_mockModule("../../../src/repositories/user.repository.js", () => ({
  createUser: jest.fn(),
  findUserById: jest.fn(),
  findUserByUsername: jest.fn(),
  findUserByEmail: jest.fn(),
}));

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  addToBlacklist: jest.fn(),
}));

const { hash, compare } = await import("bcryptjs");
const { sign } = await import("jsonwebtoken");
const {
  createUser,
  findUserById,
  findUserByUsername,
  findUserByEmail,
} = await import("../../../src/repositories/user.repository.js");
const { addToBlacklist } = await import("../../../src/repositories/blacklisted-token.repository.js");

const {
  validateRegisterData,
  validateLoginData,
} = await import("../../../src/validators/user.validator.js");
const {
  registerUser,
  loginUser,
  logoutUser,
  getProfile,
} = await import("../../../src/services/user.service.js");

describe("user.service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateRegisterData", () => {
    test("retorna valido cuando todos los datos son correctos", () => {
      // Arrange
      const data = { username: "example_user", email: "example@example.com", password: "password123" };

      // Act
      const result = validateRegisterData(data);

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test("retorna error cuando falta el username", () => {
      // Arrange
      const data = { email: "example@example.com", password: "password123" };

      // Act
      const result = validateRegisterData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El nombre de usuario es obligatorio.");
    });

    test("retorna error cuando el username tiene menos de 3 caracteres", () => {
      // Arrange
      const data = { username: "ab", email: "example@example.com", password: "password123" };

      // Act
      const result = validateRegisterData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El nombre de usuario debe tener al menos 3 caracteres.");
    });

    test("retorna error cuando el email no es valido", () => {
      // Arrange
      const data = { username: "example_user", email: "no-es-correo", password: "password123" };

      // Act
      const result = validateRegisterData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El email debe ser un correo valido.");
    });

    test("retorna error cuando la contrasena tiene menos de 8 caracteres", () => {
      // Arrange
      const data = { username: "example_user", email: "example@example.com", password: "short" };

      // Act
      const result = validateRegisterData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("La contrasena debe tener al menos 8 caracteres.");
    });

    test("acumula multiples errores cuando hay varios campos invalidos", () => {
      // Arrange
      const data = { username: "ab", email: "no-es-correo", password: "short" };

      // Act
      const result = validateRegisterData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(1);
    });
  });

  describe("validateLoginData", () => {
    test("retorna valido cuando las credenciales estan presentes", () => {
      // Arrange
      const data = { username: "example_user", password: "password123" };

      // Act
      const result = validateLoginData(data);

      // Assert
      expect(result.isValid).toBe(true);
    });

    test("retorna error cuando falta el username", () => {
      // Arrange
      const data = { password: "password123" };

      // Act
      const result = validateLoginData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("El nombre de usuario es obligatorio.");
    });

    test("retorna error cuando falta la contrasena", () => {
      // Arrange
      const data = { username: "example_user" };

      // Act
      const result = validateLoginData(data);

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain("La contrasena es obligatoria.");
    });
  });

  describe("registerUser", () => {
    test("retorna success cuando el usuario no existe y la contrasena se hashea", async () => {
      // Arrange
      const data = { username: "example_user", email: "example@example.com", password: "password123" };
      findUserByUsername.mockResolvedValue(null);
      findUserByEmail.mockResolvedValue(null);
      hash.mockResolvedValue("hashed-password");
      createUser.mockResolvedValue({ id: 1 });

      // Act
      const result = await registerUser(data);

      // Assert
      expect(hash).toHaveBeenCalledWith("password123", 10);
      expect(createUser).toHaveBeenCalledWith({
        username: "example_user",
        email: "example@example.com",
        password: "hashed-password",
      });
      expect(result).toEqual({ success: true, message: "User registered successfully" });
    });

    test("retorna error cuando el username ya existe", async () => {
      // Arrange
      const data = { username: "example_user", email: "example@example.com", password: "password123" };
      findUserByUsername.mockResolvedValue({ id: 1, username: "example_user" });

      // Act
      const result = await registerUser(data);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El nombre de usuario ya esta registrado.");
      expect(createUser).not.toHaveBeenCalled();
    });

    test("retorna error cuando el email ya existe", async () => {
      // Arrange
      const data = { username: "example_user", email: "example@example.com", password: "password123" };
      findUserByUsername.mockResolvedValue(null);
      findUserByEmail.mockResolvedValue({ id: 1, email: "example@example.com" });

      // Act
      const result = await registerUser(data);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("El email ya esta registrado.");
      expect(createUser).not.toHaveBeenCalled();
    });

    test("no consulta repositorios cuando la validacion falla", async () => {
      // Arrange
      const data = { username: "", email: "", password: "" };

      // Act
      const result = await registerUser(data);

      // Assert
      expect(findUserByUsername).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe("loginUser", () => {
    test("retorna access_token cuando las credenciales son validas", async () => {
      // Arrange
      const data = { username: "example_user", password: "password123" };
      const user = { id: 1, username: "example_user", email: "example@example.com", password: "hashed" };
      findUserByUsername.mockResolvedValue(user);
      compare.mockResolvedValue(true);
      sign.mockReturnValue("token-fake");

      // Act
      const result = await loginUser(data);

      // Assert
      expect(compare).toHaveBeenCalledWith("password123", "hashed");
      expect(sign).toHaveBeenCalledWith(
        { userId: 1, username: "example_user", email: "example@example.com", jti: "jti-123" },
        expect.any(String),
        expect.objectContaining({ expiresIn: expect.any(String) })
      );
      expect(result).toEqual({ success: true, data: { access_token: "token-fake" } });
    });

    test("retorna error cuando el usuario no existe", async () => {
      // Arrange
      const data = { username: "ghost", password: "password123" };
      findUserByUsername.mockResolvedValue(null);

      // Act
      const result = await loginUser(data);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Invalid credentials");
      expect(sign).not.toHaveBeenCalled();
    });

    test("retorna error cuando la contrasena no coincide", async () => {
      // Arrange
      const data = { username: "example_user", password: "wrong-password" };
      findUserByUsername.mockResolvedValue({ id: 1, username: "example_user", password: "hashed" });
      compare.mockResolvedValue(false);

      // Act
      const result = await loginUser(data);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("Invalid credentials");
      expect(sign).not.toHaveBeenCalled();
    });

    test("retorna error cuando la validacion falla", async () => {
      // Arrange
      const data = { username: "", password: "" };

      // Act
      const result = await loginUser(data);

      // Assert
      expect(findUserByUsername).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
    });
  });

  describe("logoutUser", () => {
    test("agrega el jti a la blacklist y retorna message de exito", async () => {
      // Arrange
      const expiresAt = new Date("2026-08-10T10:00:00Z");
      addToBlacklist.mockResolvedValue(true);

      // Act
      const result = await logoutUser("jti-abc", expiresAt);

      // Assert
      expect(addToBlacklist).toHaveBeenCalledWith("jti-abc", expiresAt);
      expect(result).toEqual({ success: true, message: "User logged out successfully" });
    });
  });

  describe("getProfile", () => {
    test("retorna username y email cuando el usuario existe", async () => {
      // Arrange
      findUserById.mockResolvedValue({ id: 1, username: "example_user", email: "example@example.com" });

      // Act
      const result = await getProfile(1);

      // Assert
      expect(findUserById).toHaveBeenCalledWith(1);
      expect(result).toEqual({
        success: true,
        data: { username: "example_user", email: "example@example.com" },
      });
    });

    test("retorna error cuando el usuario no existe", async () => {
      // Arrange
      findUserById.mockResolvedValue(null);

      // Act
      const result = await getProfile(99);

      // Assert
      expect(result.success).toBe(false);
      expect(result.errors).toContain("User not found");
    });
  });
});
