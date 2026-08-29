import { jest } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("jsonwebtoken", () => {
  const verify = jest.fn();
  return { __esModule: true, default: { verify }, verify };
});

jest.unstable_mockModule("../../../src/repositories/blacklisted-token.repository.js", () => ({
  isTokenBlacklisted: jest.fn(),
  addToBlacklist: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/game.service.js", () => ({
  registerGame: jest.fn(),
  listGames: jest.fn(),
  getGame: jest.fn(),
  editGame: jest.fn(),
  removeGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/game-session.service.js", () => ({
  createGameForUser: jest.fn(),
  joinGame: jest.fn(),
  setPlayerReady: jest.fn(),
  setPlayerUnready: jest.fn(),
  startGame: jest.fn(),
  leaveGame: jest.fn(),
  endGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/game-state.service.js", () => ({
  getGameStatus: jest.fn(),
  getPlayersInGame: jest.fn(),
  getCurrentPlayer: jest.fn(),
  getTopCard: jest.fn(),
  getGameScores: jest.fn(),
  getPlayerHand: jest.fn(),
  getGameHistory: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/deck.service.js", () => ({
  dealCardsForGame: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/turn.service.js", () => ({
  playCard: jest.fn(),
  drawCard: jest.fn(),
}));

jest.unstable_mockModule("../../../src/services/uno-call.service.js", () => ({
  sayUno: jest.fn(),
  challengeUno: jest.fn(),
}));

const { verify } = await import("jsonwebtoken");
const { isTokenBlacklisted } = await import("../../../src/repositories/blacklisted-token.repository.js");
const { registerGame, listGames, getGame, editGame, removeGame } =
  await import("../../../src/services/game.service.js");
const { createGameForUser, joinGame, setPlayerReady, setPlayerUnready, startGame, leaveGame, endGame } =
  await import("../../../src/services/game-session.service.js");
const { getGameStatus, getPlayersInGame, getCurrentPlayer, getTopCard, getGameScores, getPlayerHand, getGameHistory } =
  await import("../../../src/services/game-state.service.js");
const { dealCardsForGame } = await import("../../../src/services/deck.service.js");
const { playCard, drawCard } = await import("../../../src/services/turn.service.js");
const { sayUno, challengeUno } = await import("../../../src/services/uno-call.service.js");
const { app } = await import("../../../src/app.js");

const validToken = () => {
  verify.mockReturnValue({ userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 });
  isTokenBlacklisted.mockResolvedValue(false);
  return "Bearer token-valido";
};

describe("games.controller (integracion)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POST /api/games", () => {
    test("retorna 201 con message y game_id cuando el usuario autenticado crea el juego", async () => {
      // Arrange
      createGameForUser.mockResolvedValue({
        success: true,
        data: { message: "Game created successfully", game_id: 10 },
      });

      // Act
      const response = await request(app)
        .post("/api/games")
        .set("Authorization", validToken())
        .send({ title: "UNO", maxPlayers: 4 });

      // Assert
      expect(createGameForUser).toHaveBeenCalledWith(
        { title: "UNO", maxPlayers: 4 },
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(201);
      expect(response.body).toEqual({ message: "Game created successfully", game_id: 10 });
    });

    test("retorna 400 cuando la validacion falla", async () => {
      // Arrange
      createGameForUser.mockResolvedValue({
        success: false,
        statusCode: 400,
        errors: ["El titulo es obligatorio."],
      });

      // Act
      const response = await request(app)
        .post("/api/games")
        .set("Authorization", validToken())
        .send({ title: "", maxPlayers: 1 });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El titulo es obligatorio.");
    });

    test("retorna 401 cuando no se envia token", async () => {
      // Act
      const response = await request(app).post("/api/games").send({ title: "UNO" });

      // Assert
      expect(response.status).toBe(401);
    });
  });

  describe("POST /api/games/:id/join", () => {
    test("retorna 200 cuando el usuario se une al juego", async () => {
      // Arrange
      joinGame.mockResolvedValue({ success: true, data: { message: "User joined the game successfully" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/join")
        .set("Authorization", validToken());

      // Assert
      expect(joinGame).toHaveBeenCalledWith(
        "1",
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "User joined the game successfully" });
    });

    test("retorna 409 cuando el juego esta lleno", async () => {
      // Arrange
      joinGame.mockResolvedValue({ success: false, statusCode: 409, errors: ["El juego esta lleno."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/join")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(409);
      expect(response.body.errors).toContain("El juego esta lleno.");
    });

    test("retorna 401 cuando no se envia token", async () => {
      // Act
      const response = await request(app).post("/api/games/1/join");

      // Assert
      expect(response.status).toBe(401);
    });
  });

  describe("POST /api/games/:id/ready", () => {
    test("retorna 200 cuando el jugador se marca listo", async () => {
      // Arrange
      setPlayerReady.mockResolvedValue({ success: true, data: { message: "Player ready" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/ready")
        .set("Authorization", validToken());

      // Assert
      expect(setPlayerReady).toHaveBeenCalledWith(
        "1",
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "Player ready" });
    });

    test("retorna 404 cuando el usuario no esta en el juego", async () => {
      // Arrange
      setPlayerReady.mockResolvedValue({ success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/ready")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("POST /api/games/:id/unready (H35)", () => {
    test("retorna 200 cuando el jugador quita su listo", async () => {
      // Arrange
      setPlayerUnready.mockResolvedValue({ success: true, data: { message: "Player not ready" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/unready")
        .set("Authorization", validToken());

      // Assert
      expect(setPlayerUnready).toHaveBeenCalledWith(
        "1",
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "Player not ready" });
    });

    test("retorna 404 cuando el usuario no esta en el juego", async () => {
      // Arrange
      setPlayerUnready.mockResolvedValue({ success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/unready")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("POST /api/games/:id/start", () => {
    test("retorna 200 cuando el creador inicia el juego", async () => {
      // Arrange
      startGame.mockResolvedValue({ success: true, data: { message: "Game started successfully" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/start")
        .set("Authorization", validToken());

      // Assert
      expect(startGame).toHaveBeenCalledWith(
        "1",
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "Game started successfully" });
    });

    test("retorna 403 cuando el caller no es el creador", async () => {
      // Arrange
      startGame.mockResolvedValue({ success: false, statusCode: 403, errors: ["Solo el creador puede iniciar el juego."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/start")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(403);
    });

    test("retorna 409 cuando no todos estan listos", async () => {
      // Arrange
      startGame.mockResolvedValue({ success: false, statusCode: 409, errors: ["No todos los jugadores estan listos."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/start")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe("POST /api/games/:id/leave", () => {
    test("retorna 200 cuando el usuario abandona el juego", async () => {
      // Arrange
      leaveGame.mockResolvedValue({ success: true, data: { message: "User left the game successfully" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/leave")
        .set("Authorization", validToken());

      // Assert
      expect(leaveGame).toHaveBeenCalledWith(
        "1",
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "User left the game successfully" });
    });

    test("retorna 404 cuando el usuario no esta en el juego", async () => {
      // Arrange
      leaveGame.mockResolvedValue({ success: false, statusCode: 404, errors: ["El usuario no esta en el juego."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/leave")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("POST /api/games/:id/end", () => {
    test("retorna 200 cuando el creador finaliza el juego", async () => {
      // Arrange
      endGame.mockResolvedValue({ success: true, data: { message: "Game ended successfully" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/end")
        .set("Authorization", validToken());

      // Assert
      expect(endGame).toHaveBeenCalledWith(
        "1",
        { userId: 1, username: "alice", email: "alice@example.com", jti: "jti-1", exp: 1800000000 }
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "Game ended successfully" });
    });

    test("retorna 403 cuando el caller no es el creador", async () => {
      // Arrange
      endGame.mockResolvedValue({ success: false, statusCode: 403, errors: ["Solo el creador puede finalizar el juego."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/end")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(403);
    });
  });

  describe("POST /api/games/:id/deal", () => {
    test("retorna 200 con el mensaje cuando el usuario autenticado reparte cartas", async () => {
      // Arrange
      dealCardsForGame.mockResolvedValue({
        success: true,
        data: { message: "Cards dealt successfully", players_dealt: 2, cards_per_player: 7 },
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/deal")
        .set("Authorization", validToken());

      // Assert
      expect(dealCardsForGame).toHaveBeenCalledWith("1", {});
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        message: "Cards dealt successfully",
        players_dealt: 2,
        cards_per_player: 7,
      });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      dealCardsForGame.mockResolvedValue({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app)
        .post("/api/games/99/deal")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(404);
    });

    test("retorna 409 cuando el juego no esta activo", async () => {
      // Arrange
      dealCardsForGame.mockResolvedValue({
        success: false,
        statusCode: 409,
        errors: ["El juego no esta en estado active para repartir cartas."],
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/deal")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe("POST /api/games/:id/play", () => {
    test("retorna 200 cuando el jugador autenticado juega una carta valida", async () => {
      // Arrange
      playCard.mockResolvedValue({ success: true, data: { message: "Card played successfully" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/play")
        .set("Authorization", validToken())
        .send({ color: "red", value: "5" });

      // Assert
      expect(playCard).toHaveBeenCalledWith(
        "1",
        1,
        { color: "red", value: "5" },
        undefined
      );
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "Card played successfully" });
    });

    test("retorna 400 cuando la carta no es valida sobre la carta actual", async () => {
      // Arrange
      playCard.mockResolvedValue({
        success: false,
        statusCode: 400,
        errors: ["La carta no se puede jugar sobre la carta actual."],
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/play")
        .set("Authorization", validToken())
        .send({ color: "blue", value: "7" });

      // Assert
      expect(response.status).toBe(400);
    });

    test("retorna 403 cuando no es el turno del jugador", async () => {
      // Arrange
      playCard.mockResolvedValue({ success: false, statusCode: 403, errors: ["No es tu turno."] });

      // Act
      const response = await request(app)
        .post("/api/games/1/play")
        .set("Authorization", validToken())
        .send({ color: "red", value: "5" });

      // Assert
      expect(response.status).toBe(403);
    });
  });

  describe("POST /api/games/:id/draw", () => {
    test("retorna 200 con la carta robada cuando no hay jugadas validas", async () => {
      // Arrange
      drawCard.mockResolvedValue({
        success: true,
        data: { message: "Card drawn successfully", card: { color: "green", value: "9" } },
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/draw")
        .set("Authorization", validToken());

      // Assert
      expect(drawCard).toHaveBeenCalledWith("1", 1);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        message: "Card drawn successfully",
        card: { color: "green", value: "9" },
      });
    });

    test("retorna 409 cuando el jugador tiene cartas jugables", async () => {
      // Arrange
      drawCard.mockResolvedValue({
        success: false,
        statusCode: 409,
        errors: ["Debes jugar una carta jugable en lugar de robar."],
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/draw")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe("POST /api/games/:id/uno", () => {
    test("retorna 200 cuando el jugador dice UNO con 1 carta", async () => {
      // Arrange
      sayUno.mockResolvedValue({ success: true, data: { message: "UNO said successfully" } });

      // Act
      const response = await request(app)
        .post("/api/games/1/uno")
        .set("Authorization", validToken());

      // Assert
      expect(sayUno).toHaveBeenCalledWith("1", 1);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: "UNO said successfully" });
    });

    test("retorna 400 cuando al jugador le quedan mas de 1 carta", async () => {
      // Arrange
      sayUno.mockResolvedValue({
        success: false,
        statusCode: 400,
        errors: ["Solo puedes decir UNO cuando te queda 1 carta."],
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/uno")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe("POST /api/games/:id/challenge-uno", () => {
    test("retorna 200 cuando el desafio es exitoso (roba 2 cartas)", async () => {
      // Arrange
      challengeUno.mockResolvedValue({
        success: true,
        data: { message: "Challenge successful", challenged: 2, penalty_cards: 2 },
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/challenge-uno")
        .set("Authorization", validToken())
        .send({ challengedUserId: 2 });

      // Assert
      expect(challengeUno).toHaveBeenCalledWith("1", 1, 2);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        message: "Challenge successful",
        challenged: 2,
        penalty_cards: 2,
      });
    });

    test("retorna 400 cuando el jugador desafiado ya dijo UNO", async () => {
      // Arrange
      challengeUno.mockResolvedValue({
        success: false,
        statusCode: 400,
        errors: ["El jugador ya dijo UNO."],
      });

      // Act
      const response = await request(app)
        .post("/api/games/1/challenge-uno")
        .set("Authorization", validToken())
        .send({ challengedUserId: 2 });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe("GET /api/games/:id/state", () => {
    test("retorna 200 con el estado del juego", async () => {
      // Arrange
      getGameStatus.mockResolvedValue({ success: true, data: { game_id: 2, state: "active" } });

      // Act
      const response = await request(app).get("/api/games/2/state");

      // Assert
      expect(getGameStatus).toHaveBeenCalledWith("2");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ game_id: 2, state: "active" });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getGameStatus.mockResolvedValue({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99/state");

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/games/:id/players", () => {
    test("retorna 200 con el roster de jugadores (user_id, user, is_ready)", async () => {
      // Arrange
      getPlayersInGame.mockResolvedValue({
        success: true,
        data: {
          game_id: 2,
          players: [
            { user_id: 1, user: "alice", is_ready: false },
            { user_id: 2, user: "bob", is_ready: true },
          ],
        },
      });

      // Act
      const response = await request(app).get("/api/games/2/players");

      // Assert
      expect(getPlayersInGame).toHaveBeenCalledWith("2");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        game_id: 2,
        players: [
          { user_id: 1, user: "alice", is_ready: false },
          { user_id: 2, user: "bob", is_ready: true },
        ],
      });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getPlayersInGame.mockResolvedValue({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99/players");

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/games/:id/current-player", () => {
    test("retorna 200 con el jugador actual", async () => {
      // Arrange
      getCurrentPlayer.mockResolvedValue({ success: true, data: { game_id: 2, current_player: "alice" } });

      // Act
      const response = await request(app).get("/api/games/2/current-player");

      // Assert
      expect(getCurrentPlayer).toHaveBeenCalledWith("2");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ game_id: 2, current_player: "alice" });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getCurrentPlayer.mockResolvedValue({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99/current-player");

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/games/:id/top-card", () => {
    test("retorna 200 con la carta superior", async () => {
      // Arrange
      getTopCard.mockResolvedValue({ success: true, data: { game_id: 2, top_card: { color: "green", value: "+2" } } });

      // Act
      const response = await request(app).get("/api/games/2/top-card");

      // Assert
      expect(getTopCard).toHaveBeenCalledWith("2");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ game_id: 2, top_card: { color: "green", value: "+2" } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getTopCard.mockResolvedValue({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99/top-card");

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/games/:id/scores", () => {
    test("retorna 200 con los scores agrupados", async () => {
      // Arrange
      getGameScores.mockResolvedValue({ success: true, data: { game_id: 2, scores: { alice: 120 } } });

      // Act
      const response = await request(app).get("/api/games/2/scores");

      // Assert
      expect(getGameScores).toHaveBeenCalledWith("2");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ game_id: 2, scores: { alice: 120 } });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getGameScores.mockResolvedValue({ success: false, statusCode: 404, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99/scores");

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/games/:id/hand", () => {
    test("retorna 200 con la mano del usuario autenticado", async () => {
      // Arrange
      getPlayerHand.mockResolvedValue({
        success: true,
        data: {
          game_id: 2,
          user_id: 1,
          count: 2,
          hand: [{ color: "red", value: "5" }, { color: "blue", value: "7" }],
        },
      });

      // Act
      const response = await request(app)
        .get("/api/games/2/hand")
        .set("Authorization", validToken());

      // Assert: usa SIEMPRE req.user.userId (1), ignora cualquier body/query.
      expect(getPlayerHand).toHaveBeenCalledWith("2", 1);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        game_id: 2,
        user_id: 1,
        count: 2,
        hand: [{ color: "red", value: "5" }, { color: "blue", value: "7" }],
      });
    });

    test("retorna 404 cuando el jugador no participa en el juego", async () => {
      // Arrange
      getPlayerHand.mockResolvedValue({
        success: false,
        statusCode: 404,
        errors: ["El jugador no participa en este juego."],
      });

      // Act
      const response = await request(app)
        .get("/api/games/2/hand")
        .set("Authorization", validToken());

      // Assert
      expect(response.status).toBe(404);
    });

    test("retorna 401 sin token", async () => {
      // Act
      const response = await request(app).get("/api/games/2/hand");

      // Assert
      expect(response.status).toBe(401);
    });
  });

  describe("GET /api/games/:id/history", () => {
    test("retorna 200 con el historial de movimientos", async () => {
      // Arrange
      getGameHistory.mockResolvedValue({
        success: true,
        data: {
          game_id: 2,
          turn_history: [
            { type: "play", userId: 1, card: { color: "red", value: "5" }, at: "2026-08-22T00:00:00Z" },
          ],
        },
      });

      // Act
      const response = await request(app).get("/api/games/2/history");

      // Assert
      expect(getGameHistory).toHaveBeenCalledWith("2");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        game_id: 2,
        turn_history: [{ type: "play", userId: 1, card: { color: "red", value: "5" }, at: "2026-08-22T00:00:00Z" }],
      });
    });

    test("retorna 409 cuando la partida no esta repartida", async () => {
      // Arrange
      getGameHistory.mockResolvedValue({
        success: false,
        statusCode: 409,
        errors: ["Aun no se ha repartido el mazo de este juego."],
      });

      // Act
      const response = await request(app).get("/api/games/2/history");

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe("GET /api/games", () => {
    test("retorna 200 con la lista de juegos", async () => {
      // Arrange
      listGames.mockResolvedValue({
        success: true,
        data: [{ id: 1, title: "UNO" }, { id: 2, title: "Uno Party" }],
      });

      // Act
      const response = await request(app).get("/api/games");

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
    });
  });

  describe("GET /api/games/:id", () => {
    test("retorna 200 con el juego cuando existe", async () => {
      // Arrange
      getGame.mockResolvedValue({ success: true, data: { id: 1, title: "UNO" } });

      // Act
      const response = await request(app).get("/api/games/1");

      // Assert
      expect(getGame).toHaveBeenCalledWith("1");
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ id: 1, title: "UNO" });
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      getGame.mockResolvedValue({ success: false, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).get("/api/games/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Juego no encontrado.");
    });
  });

  describe("PUT /api/games/:id", () => {
    test("retorna 200 con el juego actualizado", async () => {
      // Arrange
      editGame.mockResolvedValue({
        success: true,
        data: { id: 1, title: "UNO Updated", status: "active", maxPlayers: 6 },
      });

      // Act
      const response = await request(app)
        .put("/api/games/1")
        .send({ title: "UNO Updated", status: "active", maxPlayers: 6 });

      // Assert
      expect(editGame).toHaveBeenCalledWith("1", {
        title: "UNO Updated",
        status: "active",
        maxPlayers: 6,
      });
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        id: 1,
        title: "UNO Updated",
        status: "active",
        maxPlayers: 6,
      });
    });

    test("retorna 400 cuando los datos son invalidos", async () => {
      // Arrange
      editGame.mockResolvedValue({ success: false, errors: ["El titulo es obligatorio."] });

      // Act
      const response = await request(app).put("/api/games/1").send({ title: "" });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body.errors).toContain("El titulo es obligatorio.");
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      editGame.mockResolvedValue({ success: false, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).put("/api/games/99").send({ title: "UNO" });

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Juego no encontrado.");
    });
  });

  describe("DELETE /api/games/:id", () => {
    test("retorna 204 cuando el juego fue eliminado", async () => {
      // Arrange
      removeGame.mockResolvedValue({ success: true });

      // Act
      const response = await request(app).delete("/api/games/1");

      // Assert
      expect(removeGame).toHaveBeenCalledWith("1");
      expect(response.status).toBe(204);
    });

    test("retorna 404 cuando el juego no existe", async () => {
      // Arrange
      removeGame.mockResolvedValue({ success: false, errors: ["Juego no encontrado."] });

      // Act
      const response = await request(app).delete("/api/games/99");

      // Assert
      expect(response.status).toBe(404);
      expect(response.body.errors).toContain("Juego no encontrado.");
    });
  });
});
