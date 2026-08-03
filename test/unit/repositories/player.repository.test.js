import { jest } from "@jest/globals";

jest.unstable_mockModule("../../../src/models/index.js", () => ({
  Player: {
    create: jest.fn(),
    findAll: jest.fn(),
    findByPk: jest.fn(),
  },
}));

const { Player } = await import("../../../src/models/index.js");
const { createPlayer, findAllPlayers, findPlayerById, updatePlayerById, deletePlayerById } =
  await import("../../../src/repositories/player.repository.js");

describe("player.repository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("createPlayer llama a Player.create y retorna un objeto plano", async () => {
    // Arrange
    const mockPlayer = { toJSON: () => ({ id: 1, name: "Alice" }) };
    Player.create.mockResolvedValue(mockPlayer);

    // Act
    const result = await createPlayer({ name: "Alice" });

    // Assert
    expect(Player.create).toHaveBeenCalledWith({ name: "Alice" });
    expect(result).toEqual({ id: 1, name: "Alice" });
  });

  test("findPlayerById retorna null cuando no existe", async () => {
    // Arrange
    Player.findByPk.mockResolvedValue(null);

    // Act
    const result = await findPlayerById(99);

    // Assert
    expect(result).toBeNull();
  });
});