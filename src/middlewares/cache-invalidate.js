// ============================================================================
// cache-invalidate.js
// Middleware de invalidacion por escritura para el memoize.
//
// El memoize cachea respuestas GET (maxAge 30s). Sin invalidacion, un POST
// que cambia el estado (p. ej. /games/:id/ready, /start, /join, /deal) deja
// los GET de ese recurso stale hasta que expira la cache (la sala de espera
// seguiria mostrando "No listo" o "waiting").
//
// Esta fabrica devuelve un middleware que, ante cualquier metodo de escritura
// (POST/PUT/DELETE/PATCH) EXITOSO, limpia la cache cuando la respuesta
// termina, de modo que el siguiente GET vuelve a ejecutar el controlador.
// ============================================================================

export const invalidateOnWrite = (cache) => (req, res, next) => {
  if (req.method !== "GET") {
    // "finish" se dispara cuando la respuesta termina de enviarse. Solo se
    // limpia si la escritura fue exitosa (status < 400); un error de dominio
    // (p. ej. 409 "ya esta en el juego") no cambio el estado.
    res.on("finish", () => {
      if (res.statusCode < 400) cache.clear();
    });
  }
  next();
};
