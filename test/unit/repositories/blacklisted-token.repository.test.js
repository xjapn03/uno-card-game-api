import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/index.js", () => ({
  BlacklistedToken: {
    create: jest.fn(),
    findOne: jest.fn(),
  },
}));

const { BlacklistedToken } = await import("../../../src/models/index.js");
const { addToBlacklist, isTokenBlacklisted } =
  await import("../../../src/repositories/blacklisted-token.repository.js");

describe("blacklisted-token.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("addToBlacklist", () => {
    test("llama a BlacklistedToken.create y retorna true cuando se crea", async () => {
      // Arrange
      const expiresAt = new Date("2026-08-10T10:00:00Z");
      BlacklistedToken.create.mockResolvedValue({ id: 1 });

      // Act
      const result = await addToBlacklist("token-abc", expiresAt);

      // Assert
      expect(BlacklistedToken.create).toHaveBeenCalledWith({
        token: "token-abc",
        expiresAt,
      });
      expect(result).toBe(true);
    });
  });

  describe("isTokenBlacklisted", () => {
    test("retorna true cuando el token existe en la blacklist", async () => {
      // Arrange
      BlacklistedToken.findOne.mockResolvedValue({ id: 1, token: "token-abc" });

      // Act
      const result = await isTokenBlacklisted("token-abc");

      // Assert
      expect(BlacklistedToken.findOne).toHaveBeenCalledWith({ where: { token: "token-abc" } });
      expect(result).toBe(true);
    });

    test("retorna false cuando el token no esta en la blacklist", async () => {
      // Arrange
      BlacklistedToken.findOne.mockResolvedValue(null);

      // Act
      const result = await isTokenBlacklisted("token-valid");

      // Assert
      expect(result).toBe(false);
    });
  });
});
