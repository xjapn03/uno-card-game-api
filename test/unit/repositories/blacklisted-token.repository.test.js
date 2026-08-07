import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/blacklisted-token.model.js", () => ({
  BlacklistedToken: {
    create: jest.fn(),
    findOne: jest.fn(),
  },
}));

const { BlacklistedToken } = await import("../../../src/models/blacklisted-token.model.js");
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
      const result = await addToBlacklist("jti-abc", expiresAt);

      // Assert
      expect(BlacklistedToken.create).toHaveBeenCalledWith({
        jti: "jti-abc",
        expiresAt,
      });
      expect(result).toBe(true);
    });
  });

  describe("isTokenBlacklisted", () => {
    test("retorna true cuando el jti existe en la blacklist", async () => {
      // Arrange
      BlacklistedToken.findOne.mockResolvedValue({ id: 1, jti: "jti-abc" });

      // Act
      const result = await isTokenBlacklisted("jti-abc");

      // Assert
      expect(BlacklistedToken.findOne).toHaveBeenCalledWith({ where: { jti: "jti-abc" } });
      expect(result).toBe(true);
    });

    test("retorna false cuando el jti no esta en la blacklist", async () => {
      // Arrange
      BlacklistedToken.findOne.mockResolvedValue(null);

      // Act
      const result = await isTokenBlacklisted("jti-valid");

      // Assert
      expect(result).toBe(false);
    });
  });
});
