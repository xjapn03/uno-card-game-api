// ============================================================================
// cache.js
// Nucleo de la cache: expiracion por tiempo (maxAge) + politica LRU.
// Enfoque: Programacion Funcional en JavaScript.
//   - FILTER        -> detecta y descarta entradas expiradas.
//   - PIPES         -> compone el pipeline de eliminacion LRU.
//   - ACCUMULATORS  -> rastrean tamano, accesos y estadisticas (reduce).
// No depende de ninguna libreria externa de memorizacion.
// ============================================================================

// ----------------------------------------------------------------------------
// Utilidades funcionales puras
// ----------------------------------------------------------------------------

// Marca de tiempo actual en milisegundos.
const now = () => Date.now();

// pipe: composicion de funciones de izquierda a derecha.
// pipe(f, g, h)(x) === h(g(f(x)))
export const pipe =
  (...fns) =>
  (input) =>
    fns.reduce((acumulador, fn) => fn(acumulador), input);

// Predicado: la entrada ya expiro en el instante `tiempo`.
const isExpired = (tiempo) => (entrada) => entrada.expiresAt <= tiempo;

// Predicado: la entrada sigue vigente en el instante `tiempo`.
const isFresh = (tiempo) => (entrada) => !isExpired(tiempo)(entrada);

// ----------------------------------------------------------------------------
// createCache
// Fabrica que retorna un almacen de cache con expiracion y politica LRU.
// Parametros:
//   - max    : numero maximo de entradas permitidas.
//   - maxAge : tiempo de vida (ms) de cada entrada desde su ultimo acceso.
// ----------------------------------------------------------------------------
export function createCache({ max = 50, maxAge = 30000 } = {}) {
  // Almacenamiento en memoria: key -> { value, lastAccess, expiresAt }
  const store = new Map();

  // ---- ACUMULADORES ----
  // `size` acumula el numero actual de entradas (se mantiene en O(1)).
  let size = 0;
  // `hits` / `misses` acumulan aciertos y fallos (util para estadisticas).
  let hits = 0;
  let misses = 0;

  // Elimina una clave del almacen y actualiza el acumulador `size`.
  const remove = (key) => {
    if (store.delete(key)) {
      size = size - 1; // acumulador: decremento manual
    }
  };

  // ---- ELIMINACION LRU (filters / pipes / accumulators) ----
  // Encuentra la entrada con el `lastAccess` mas antiguo usando un
  // ACCUMULATOR (reduce). Retorna el par [key, entry] menos reciente.
  const leastRecentlyUsed = pipe(
    (mapa) => Array.from(mapa.entries()), // [key, entry] -> lista de pares
    (pares) =>
      pares.reduce((minimo, [key, entry]) =>
        entry.lastAccess < minimo[1].lastAccess ? [key, entry] : minimo
      )
  );

  // Expulsa la entrada menos recientemente utilizada.
  const evictLRU = () => {
    if (size === 0) return;
    const [key] = leastRecentlyUsed(store);
    remove(key);
  };

  // ---- LIMPIEZA DE EXPIRADOS (filter) ----
  // Revisa el almacen y elimina toda entrada cuyo `expiresAt` ya haya pasado.
  const pruneExpired = () => {
    const tiempo = now();
    // FILTER: quedarse unicamente con los pares ya expirados.
    const clavesExpiradas = pipe(
      (mapa) => Array.from(mapa.entries()),
      (pares) => pares.filter(([key, entry]) => isExpired(tiempo)(entry)),
      (pares) => pares.map(([key]) => key) // quedarnos solo con las claves
    )(store);

    clavesExpiradas.forEach(remove);
  };

  // --------------------------------------------------------------------------
  // API publica del almacen
  // --------------------------------------------------------------------------

  // Guarda `value` bajo `key`. Si ya existia, se sobreescribe.
  // Al anadir, verifica el limite `max` y aplica la politica LRU si es necesario.
  const set = (key, value) => {
    const tiempo = now();

    if (store.has(key)) {
      // Ya existe: solo actualizamos valor y tiempos.
      const entrada = store.get(key);
      entrada.value = value;
      entrada.lastAccess = tiempo;
      entrada.expiresAt = tiempo + maxAge;
      return;
    }

    store.set(key, {
      value,
      lastAccess: tiempo,
      expiresAt: tiempo + maxAge,
    });
    size = size + 1; // ACUMULADOR: incremento manual

    // Cuando se alcanza el limite de tamano, se elimina la entrada
    // menos recientemente utilizada (politica LRU).
    if (size > max) {
      evictLRU();
    }
  };

  // Recupera `value` por `key`. Si no existe o expiro, retorna `undefined`.
  // En cada ACCESO se reinicia `lastAccess` y `expiresAt` (maxAge).
  const get = (key) => {
    const tiempo = now();
    const entrada = store.get(key);

    // Miss: no existe la clave.
    if (!entrada) {
      misses = misses + 1;
      return undefined;
    }

    // Miss por expiracion: ya caduco, se elimina del almacen.
    if (isExpired(tiempo)(entrada)) {
      remove(key);
      misses = misses + 1;
      return undefined;
    }

    // Hit: se reinicia la expiracion en accesos subsecuentes.
    hits = hits + 1;
    entrada.lastAccess = tiempo;
    entrada.expiresAt = tiempo + maxAge;
    return entrada.value;
  };

  // Expulsa todas las entradas expiradas (llamada "manual" de mantenimiento).
  const prune = () => pruneExpired();

  // H3: invalidacion SELECTIVA. Elimina solo las entradas cuya clave contenga
  // `prefix` (p. ej. "/api/stats/leaderboard"). Reemplaza al clear() global en
  // la invalidacion por escritura: una escritura en /api/scores no debe vaciar
  // toda la cache (incluidas claves de otros recursos).
  const invalidatePrefix = (prefix) => {
    for (const key of Array.from(store.keys())) {
      if (key.includes(prefix)) remove(key);
    }
  };

  // Conteo exacto recalculado con un ACUMULATOR (reduce) sobre el almacen.
  const count = () =>
    Array.from(store.values()).reduce((acumulador) => acumulador + 1, 0);

  // Estadisticas de la cache (acumuladores + recuento vivo actual).
  const stats = () => ({
    size,
    hits,
    misses,
    hitRate: size + hits + misses === 0 ? 0 : hits / (hits + misses),
    max,
    maxAge,
  });

  // Vacia por completo el almacen.
  const clear = () => {
    store.clear();
    size = 0;
  };

  return { set, get, prune, count, stats, clear, invalidatePrefix };
}
