import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../../../src/services/player.service.js", () => ({
  registerPlayer: jest.fn(),
  listPlayers: jest.fn(),
  getPlayer: jest.fn(),
  editPlayer: jest.fn(),
  removePlayer: jest.fn(),
}));

const { registerPlayer, listPlayers, getPlayer, editPlayer, removePlayer } =
  await import("../../../src/services/player.service.js");
const { app } = await import("../../../src/app.js");

describe("POST /api/players", () => {
  test("retorna 201 y el jugador creado cuando los datos son validos", async () => {
    // Arrange
    registerPlayer.mockResolvedValue({ success: true, data: { id: 1, name: "Alice" } });

    // Act
    const response = await request(app).post("/api/players").send({ name: "Alice" });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ id: 1, name: "Alice" });
  });

  test("retorna 400 cuando los datos son invalidos", async () => {
    // Arrange
    registerPlayer.mockResolvedValue({ success: false, errors: ["El nombre es obligatorio."] });

    // Act
    const response = await request(app).post("/api/players").send({});

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.errors).toContain("El nombre es obligatorio.");
  });
});