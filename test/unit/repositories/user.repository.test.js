import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/user.model.js", () => ({
  User: {
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
  },
}));

const { User } = await import("../../../src/models/user.model.js");
const { createUser, findUserById, findUsersByIds, findUserByUsername, findUserByEmail } =
  await import("../../../src/repositories/user.repository.js");

describe("user.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createUser", () => {
    test("llama a User.create y retorna un objeto plano", async () => {
      // Arrange
      const userData = { username: "alice", email: "alice@example.com", password: "hash123" };
      const mockUser = { toJSON: () => ({ id: 1, ...userData }) };
      User.create.mockResolvedValue(mockUser);

      // Act
      const result = await createUser(userData);

      // Assert
      expect(User.create).toHaveBeenCalledWith(userData);
      expect(result).toEqual({ id: 1, username: "alice", email: "alice@example.com", password: "hash123" });
    });
  });

  describe("findUserById", () => {
    test("llama a User.findByPk y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUser = { toJSON: () => ({ id: 1, username: "alice" }) };
      User.findByPk.mockResolvedValue(mockUser);

      // Act
      const result = await findUserById(1);

      // Assert
      expect(User.findByPk).toHaveBeenCalledWith(1);
      expect(result).toEqual({ id: 1, username: "alice" });
    });

    test("retorna null cuando el usuario no existe", async () => {
      // Arrange
      User.findByPk.mockResolvedValue(null);

      // Act
      const result = await findUserById(99);

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("findUsersByIds (H9: batch para /state, /players y /scores)", () => {
    test("llama a User.findAll con WHERE id IN y retorna objetos planos", async () => {
      // Arrange
      const mockUsers = [
        { toJSON: () => ({ id: 1, username: "alice" }) },
        { toJSON: () => ({ id: 2, username: "bob" }) },
      ];
      User.findAll.mockResolvedValue(mockUsers);

      // Act
      const result = await findUsersByIds([1, 2]);

      // Assert
      expect(User.findAll).toHaveBeenCalledWith({ where: { id: [1, 2] } });
      expect(result).toEqual([
        { id: 1, username: "alice" },
        { id: 2, username: "bob" },
      ]);
    });

    test("retorna [] sin tocar la BD cuando ids viene vacio", async () => {
      // Act
      const result = await findUsersByIds([]);

      // Assert
      expect(User.findAll).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    test("retorna [] sin tocar la BD cuando ids es null", async () => {
      // Act
      const result = await findUsersByIds(null);

      // Assert
      expect(User.findAll).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });

  describe("findUserByUsername", () => {
    test("llama a User.findOne y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUser = { toJSON: () => ({ id: 1, username: "alice" }) };
      User.findOne.mockResolvedValue(mockUser);

      // Act
      const result = await findUserByUsername("alice");

      // Assert
      expect(User.findOne).toHaveBeenCalledWith({ where: { username: "alice" } });
      expect(result).toEqual({ id: 1, username: "alice" });
    });

    test("retorna null cuando no existe el username", async () => {
      // Arrange
      User.findOne.mockResolvedValue(null);

      // Act
      const result = await findUserByUsername("ghost");

      // Assert
      expect(result).toBeNull();
    });
  });

  describe("findUserByEmail", () => {
    test("llama a User.findOne y retorna un objeto plano cuando existe", async () => {
      // Arrange
      const mockUser = { toJSON: () => ({ id: 1, email: "alice@example.com" }) };
      User.findOne.mockResolvedValue(mockUser);

      // Act
      const result = await findUserByEmail("alice@example.com");

      // Assert
      expect(User.findOne).toHaveBeenCalledWith({ where: { email: "alice@example.com" } });
      expect(result).toEqual({ id: 1, email: "alice@example.com" });
    });

    test("retorna null cuando no existe el email", async () => {
      // Arrange
      User.findOne.mockResolvedValue(null);

      // Act
      const result = await findUserByEmail("nobody@example.com");

      // Assert
      expect(result).toBeNull();
    });
  });
});
