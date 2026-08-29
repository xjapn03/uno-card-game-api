import {
  createGame,
  findGameById,
  updateGameById,
} from "../repositories/game.repository.js";
import {
  addPlayerToGame,
  removePlayerFromGame,
  findParticipation,
  findPlayersByGame,
  markPlayerReady,
  unmarkPlayerReady,
  areAllPlayersReady,
  countPlayersInGame,
} from "../repositories/game-player.repository.js";
import {
  getState,
  saveState,
  removePlayerFromState,
  recordLeaver,
  hasLeft,
  expireFinishedState,
  withGameLock,
} from "../repositories/game-state.repository.js";
import {
  createPlayer,
  findPlayerByUserId,
} from "../repositories/player.repository.js";
import {
  finishGameWithWinner,
  finishGameNoWinner,
} from "./game-status.service.js";
import { validateCreateGameData } from "../validators/game-session.validator.js";
import { Either } from "../monads/either.monad.js";
import { ok, fail, toContract } from "../monads/result.js";

// Capa de logica de negocio de sesiones de juego: crear, unirse, listo,
// iniciar, abandonar y finalizar un juego. Requiere el usuario autenticado.
// La validacion pura vive en src/validators/.
//
// REFACTOR (Actividad 2 - Functor/Monad):
// Las guardas repetitivas del tipo
//   if (!game) return { success: false, statusCode: 404, errors };
// se reescribieron como una pipeline del Monad Either. El Left de cada paso
// cortocircuita automaticamente el resto de la cadena y `fold` reconvierte
// el Either al contrato { success, data, errors, statusCode } que ya
// consume el controller. El comportamiento publico es identico.
//
// Los helpers ok/fail/toContract viven en src/monads/result.js y se comparten
// con deck.service.js (DRY): cambiar el contrato HTTP = cambiar un solo archivo.

// Reconoce el error de "juego no encontrado" (reutilizado por todos los flujos).
const findGameOrFail = async (gameId) => {
  const game = await findGameById(gameId);
  return game ? ok(game) : fail(404, ["Juego no encontrado."]);
};

// Garantiza que el usuario tenga un perfil de Player asociado.
const ensurePlayerForUser = async (user) => {
  const existingPlayer = await findPlayerByUserId(user.userId);
  if (existingPlayer) return existingPlayer;

  return createPlayer({
    name: user.username,
    email: user.email,
    userId: user.userId,
  });
};

export const createGameForUser = async (gameData, user) => {
  const result = await Either.pipe(
    Either.fromValidation(validateCreateGameData(gameData), 400),
    async () => createGame({ ...gameData, creatorId: user.userId }),
    async (game) => {
      await ensurePlayerForUser(user);
      await addPlayerToGame(game.id, user.userId);
      return ok({ message: "Game created successfully", game_id: game.id });
    }
  );

  return toContract(result);
};

export const joinGame = async (gameId, user) => {
  const result = await Either.pipe(
    ok(gameId),
    findGameOrFail,
    async (game) =>
      game.status === "waiting"
        ? ok(game)
        : fail(409, ["El juego no acepta nuevos jugadores."]),
    async (game) => {
      const playersInGame = await countPlayersInGame(gameId);
      return playersInGame < game.maxPlayers
        ? ok(game)
        : fail(409, ["El juego esta lleno."]);
    },
    async (game) => {
      const participation = await findParticipation(user.userId, gameId);
      return participation
        ? fail(409, ["El usuario ya esta en el juego."])
        : ok(game);
    },
    async (game) =>
      hasLeft(gameId, user.userId)
        ? fail(409, ["No puedes volver a unirte a una partida que abandonaste."])
        : ok(game),
    async () => {
      await ensurePlayerForUser(user);
      await addPlayerToGame(gameId, user.userId);
      return ok({ message: "User joined the game successfully" });
    }
  );

  return toContract(result);
};

// H35: una sola pipeline para ready/unready (solo cambia el flag y el mensaje).
const updatePlayerReady = async (gameId, user, isReady) => {
  const result = await Either.pipe(
    ok(gameId),
    findGameOrFail,
    async () => {
      const participation = await findParticipation(user.userId, gameId);
      return participation
        ? ok(participation)
        : fail(404, ["El usuario no esta en el juego."]);
    },
    async () => {
      if (isReady) await markPlayerReady(gameId, user.userId);
      else await unmarkPlayerReady(gameId, user.userId);
      return ok({ message: isReady ? "Player ready" : "Player not ready" });
    }
  );

  return toContract(result);
};

export const setPlayerReady = (gameId, user) => updatePlayerReady(gameId, user, true);

// H35: desmarcarse de "listo" — quien se marco por error ya no queda atascado
// esperando a que el creador inicie.
export const setPlayerUnready = (gameId, user) => updatePlayerReady(gameId, user, false);

export const startGame = async (gameId, user) => {
  const result = await Either.pipe(
    ok(gameId),
    findGameOrFail,
    async (game) =>
      game.creatorId === user.userId
        ? ok(game)
        : fail(403, ["Solo el creador puede iniciar el juego."]),
    async (game) =>
      game.status === "waiting"
        ? ok(game)
        : fail(409, ["El juego no esta en estado waiting."]),
    async () => {
      const playersInGame = await countPlayersInGame(gameId);
      return playersInGame >= 2
        ? ok(playersInGame)
        : fail(409, ["Se necesitan al menos 2 jugadores."]);
    },
    async () => {
      const allReady = await areAllPlayersReady(gameId);
      return allReady
        ? ok(true)
        : fail(409, ["No todos los jugadores estan listos."]);
    },
    async () => {
      await updateGameById(gameId, { status: "active" });
      return ok({ message: "Game started successfully" });
    }
  );

  return toContract(result);
};

export const leaveGame = async (gameId, user) => {
  // H30: mutex por partida — evita que un leave concurrente con el ultimo
  // play-card finalice/duplique la partida.
  const result = await withGameLock(gameId, () =>
    Either.pipe(
      ok(gameId),
      findGameOrFail,
      async (game) =>
        game.status === "finished"
          ? fail(409, ["No se puede abandonar un juego finalizado."])
          : ok(game),
      async (game) => {
        const participation = await findParticipation(user.userId, gameId);
        return participation
          ? ok({ game, participation })
          : fail(404, ["El usuario no esta en el juego."]);
      },
      async ({ game }) => {
        await removePlayerFromGame(gameId, user.userId);
        recordLeaver(gameId, user.userId);

        // Partida ya repartida (estado en memoria): se quita al jugador del
        // estado. Si quedan menos de 2, el ultimo que quedo GANA y la partida
        // termina (o termina sin ganador si no quedo nadie).
        const state = getState(gameId);
        if (state) {
          const nextState = removePlayerFromState(state, user.userId);
          saveState(gameId, nextState);

          if (nextState.playersOrder.length < 2) {
            if (nextState.playersOrder.length === 1) {
              const { winnerId, total } = await finishGameWithWinner(
                gameId,
                nextState,
                nextState.playersOrder[0]
              );
              return ok({
                message: "User left the game successfully",
                game_over: true,
                winner: winnerId,
                score: total,
              });
            }
            await finishGameNoWinner(gameId, nextState);
            return ok({ message: "User left the game successfully", game_over: true });
          }

          return ok({ message: "User left the game successfully" });
        }

        // Sin partida repartida (sala waiting): si quedan menos de 2 jugadores
        // la partida no puede arrancar -> se finaliza para que no quede colgada.
        const remaining = await countPlayersInGame(gameId);
        if (remaining < 2) {
          await updateGameById(gameId, { status: "finished" });
          // H14: la sala murio; sus leavers no deben quedarse en memoria.
          expireFinishedState(gameId);
          return ok({ message: "User left the game successfully", game_over: true });
        }

        // H34: si el CREADOR abandona la sala waiting, la creacion se
        // transfiere al jugador que lleva mas tiempo (findPlayersByGame ordena
        // por joinedAt ASC). Sin esto la partida quedaria huerfana: solo el
        // creador puede iniciarla (startGame).
        if (game.status === "waiting" && game.creatorId === user.userId) {
          const participations = await findPlayersByGame(gameId);
          if (participations.length > 0) {
            await updateGameById(gameId, { creatorId: participations[0].userId });
          }
        }

        return ok({ message: "User left the game successfully" });
      }
    )
  );

  return toContract(result);
};

export const endGame = async (gameId, user) => {
  const result = await Either.pipe(
    ok(gameId),
    findGameOrFail,
    async (game) =>
      game.creatorId === user.userId
        ? ok(game)
        : fail(403, ["Solo el creador puede finalizar el juego."]),
    async (game) =>
      game.status === "active"
        ? ok(game)
        : fail(409, ["El juego no esta en progreso."]),
    async () => {
      await updateGameById(gameId, { status: "finished" });
      // H14: si hay estado en memoria (partida repartida), se marca finished
      // para que el TTL lo purgue; la BD queda como fuente de verdad.
      const state = getState(gameId);
      if (state) saveState(gameId, { ...state, status: "finished" });
      return ok({ message: "Game ended successfully" });
    }
  );

  return toContract(result);
};