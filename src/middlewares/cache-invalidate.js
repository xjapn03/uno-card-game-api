// ============================================================================
// cache-invalidate.js
// Middleware de invalidacion por escritura para el memoize.
//
// El memoize cachea respuestas GET (maxAge 30s). Sin invalidacion, un POST
// que cambia el estado (p. ej. /games/:id/ready, /start, /join, /deal) deja
// los GET de ese recurso stale hasta que expira la cache (la sala de espera
// seguiria mostrando "No listo" o "waiting").
//
// H3: la invalidacion es SELECTIVA por prefijo de ruta, no un clear() global.
// Una escritura en /api/scores invalida solo las claves cuyo path contenga
// los prefijos afectados (el leaderboard); una escritura en /api/auth NO
// vacia la cache de otros recursos. Antes, cualquier POST/PUT/DELETE exitoso
// limpiaba TODA la cache (clear global innecesario).
//
// Esta fabrica devuelve un middleware que, ante cualquier metodo de escritura
// (POST/PUT/DELETE/PATCH) EXITOSO, invalida las claves de los prefijos
// mapeados para esa ruta, de modo que el siguiente GET vuelve a ejecutar el
// controlador.
// ============================================================================

// Mapa ruta-de-escritura -> prefijos de clave de cache a invalidar.
// La clave de cache es "GET:/api/stats/leaderboard#Authorization=...".
const DEFAULT_SCOPES = {
  "/api/scores": ["/api/scores", "/api/stats/leaderboard"],
  "/api/players": ["/api/players", "/api/stats/leaderboard"],
  "/api/games": ["/api/games", "/api/stats/leaderboard"],
};

export const invalidateOnWrite = (cache, { scopes = DEFAULT_SCOPES } = {}) => (
  req,
  res,
  next
) => {
  if (req.method !== "GET") {
    // "finish" se dispara cuando la respuesta termina de enviarse. Solo se
    // invalida si la escritura fue exitosa (status < 400); un error de dominio
    // (p. ej. 409 "ya esta en el juego") no cambio el estado.
    res.on("finish", () => {
      if (res.statusCode < 400) {
        const path = req.originalUrl || req.url;
        // H3: solo los prefijos afectados por esta escritura (no toda la cache).
        for (const [writePrefix, cachePrefixes] of Object.entries(scopes)) {
          if (path.startsWith(writePrefix)) {
            cachePrefixes.forEach((prefix) => cache.invalidatePrefix(prefix));
          }
        }
      }
    });
  }
  next();
};
