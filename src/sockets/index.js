import { Server } from "socket.io";
import { env } from "../config/env.js";
import { verifyToken } from "../middlewares/jwt.js";
import { registerGameSocketHandlers } from "./game.socket.js";

// Inicializa socket.io sobre el httpServer de Express (Req. 12 - multijugador).
//
// - AUTENTICACION: se aplica como middleware de socket.io reutilizando
//   verifyToken (la misma logica JWT del HTTP, DRY). Cuando next recibe un
//   Error, socket.io DESCONECTA al cliente (rechazo limpio).
// - DELEGACION: el handler de juego (game.socket.js) solo traduce eventos WS a
//   llamadas a los services ya construidos (DIP), igual que un controller HTTP.
//
// Se elige socket.io sobre "ws" porque trae salas, autenticacion por middleware
// y fetchSockets para broadcast concurrente con Promise.allSettled.
export const createSocketServer = (httpServer) => {
  const io = new Server(httpServer, { cors: { origin: env.corsOrigin } });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Token no proporcionado."));

      const payload = await verifyToken(token);
      socket.data.user = {
        userId: payload.userId,
        username: payload.username,
        email: payload.email,
      };
      return next();
    } catch (error) {
      // Distingue "revocado" de "firma invalida" igual que el HTTP.
      return next(
        new Error(error?.message === "Token invalido." ? "Token invalido." : "Token invalido o expirado.")
      );
    }
  });

  registerGameSocketHandlers(io);

  return io;
};
