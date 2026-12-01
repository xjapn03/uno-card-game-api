// ============================================================================
// memoize.js
// Middleware Express configurable de memorizacion para la API Capstone.
//
// Es una FACTORIA: recibe la configuracion (objeto JSON) y retorna el
// middleware con la forma (req, res, next). La logica de cache se delega
// a createCache de cache.js.
//
// Configuracion:
//   {
//     "max": 50,                // max. de entradas (politica LRU)
//     "maxAge": 30000,          // tiempo de vida en ms (se reinicia al acceder)
//     "methods": ["GET"],       // metodos que se cachean
//     "headers": ["Authorization"], // [opcional] headers que participan en la clave
//     "enabled": true           // si es false, el middleware solo hace next()
//   }
// ============================================================================

import { createCache } from "./cache.js";

// ----------------------------------------------------------------------------
// Construye la clave de cache: metodo HTTP + URL (incluye query string).
// Opcionalmente incorpora encabezados de solicitud seleccionados.
// Incluir "Authorization" separa las respuestas de cada usuario (no se
// filtran datos entre ellos) y deja compartida la clave de los GET publicos.
// ----------------------------------------------------------------------------
const buildCacheKey = (req, headers) => {
  const url = req.originalUrl || req.url; // /api/players?name=alice
  const base = `${req.method}:${url}`;

  // Si no se configuraron headers, la clave es metodo + URL.
  if (!headers || headers.length === 0) return base;

  // Incorpora los headers configurados para diferenciar variantes.
  const firma = headers
    .map((nombre) => `${nombre}=${req.get(nombre) ?? ""}`)
    .join("&");

  return `${base}#${firma}`;
};

// ----------------------------------------------------------------------------
// memoize(config) -> middleware Express
// ----------------------------------------------------------------------------
export const memoize = (config = {}) => {
  const cache = createCache(config);
  const methods = config.methods ?? ["GET"];
  const headers = config.headers ?? [];
  const exclude = config.exclude ?? [];
  const enabled = config.enabled ?? true;

  const middleware = (req, res, next) => {
    // Desactivado (p. ej. en entorno de test para no contaminar las suites).
    if (!enabled) return next();

    // Solo se cachean los metodos permitidos (por defecto GET).
    if (!methods.includes(req.method)) return next();

    // Rutas excluidas: lecturas de sesion que cambian por socket
    // (p. ej. /api/games/... -> /state, /hand, /players, /history).
    // No se cachean: siempre ejecutan el controlador para no servir datos stale.
    if (exclude.some((prefix) => req.path.startsWith(prefix))) return next();

    const key = buildCacheKey(req, headers);

    // ---- HIT: la respuesta ya esta en cache y vigente ----
    const cacheado = cache.get(key);
    if (cacheado !== undefined) {
      res.set("X-Cache", "HIT");
      if (cacheado.contentType) {
        res.set("Content-Type", cacheado.contentType);
      }
      res.status(cacheado.statusCode).send(cacheado.body);
      return; // NO se ejecuta el controlador original.
    }

    // ---- MISS: se captura la respuesta para guardarla en la cache ----
    res.set("X-Cache", "MISS");

    // Referencia al send original de Express para no romper su comportamiento.
    const originalSend = res.send.bind(res);

    res.send = (body) => {
      // En Express 5, res.send(obj) invoca internamente res.json y ambos se
      // llaman por `this`, lo que causaria recursion infinita con nuestro
      // override. Por eso serializamos los objetos manualmente a JSON.
      const esObjeto = body !== null && typeof body === "object";
      const cuerpo = esObjeto ? JSON.stringify(body) : body;

      // Si era un objeto sin Content-Type previo, lo marcamos como JSON.
      if (esObjeto && !res.get("Content-Type")) {
        res.type("json");
      }

      cache.set(key, {
        body: cuerpo,
        statusCode: res.statusCode,
        contentType: res.get("Content-Type"),
      });

      return originalSend(cuerpo);
    };

    next();
  };

  // Expone estadisticas y control del almacen para inspeccion (demo/tests).
  middleware.stats = cache.stats;
  middleware.get = cache.get;
  middleware.set = cache.set;
  middleware.clear = cache.clear;
  middleware.prune = cache.prune;
  middleware.invalidatePrefix = cache.invalidatePrefix;

  return middleware;
};
