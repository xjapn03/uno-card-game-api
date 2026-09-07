// ============================================================================
// Helpers de la suite E2E (Actividad #1: Pruebas End-to-End).
// ----------------------------------------------------------------------------
// Todo lo que los tests necesitan para hablar con la API REAL: transporte HTTP
// con fetch nativo, ciclo de vida de usuarios y partidas, un oraculo propio de
// las reglas UNO y orquestadores que evitan repetir setup entre flujos.
//
// Decisiones de diseno:
//  - fetch nativo (Node >= 18): la actividad lo pide y evita sumar dependencias
//    (axios/got) que el proyecto no usa.
//  - CERO mocks y CERO imports de src/: la suite observa el sistema desde
//    afuera, como un cliente real. Lo unico que reimplementa son las reglas del
//    juego (oraculo independiente): si el test usara el codigo del servidor para
//    decidir que carta jugar, se estaria probando a si mismo y un bug de logica
//    pasaria desapercibido.
//  - Usuarios con prefijo `e2e_` y run id unico: las corridas repetidas no
//    colisionan y el globalTeardown puede limpiar por barrido sin tocar jamas
//    datos reales ni el seed (alice, bob, carlos).
// ============================================================================

import { appendFileSync, mkdirSync } from "node:fs";
import {
  E2E_BASE_URL,
  USERNAME_PREFIX,
  TMP_DIR,
  TRACKED_JTIS_FILE,
} from "./config.cjs";

// ---------------------------------------------------------------------------
// Transporte HTTP
// ---------------------------------------------------------------------------

/**
 * Ejecuta una peticion HTTP real contra la API y devuelve un objeto comodo de
 * asertar: { status, body, headers, method, url }.
 *
 * El cuerpo se parsea como JSON cuando es posible; si el servidor responde texto
 * plano (p. ej. el HTML de error de un proxy), `body` queda como string en lugar
 * de romper la corrida.
 *
 * @param {string} pathAndQuery - ruta de la API (p. ej. "/api/auth/login").
 * @param {Object} [options]
 * @param {string} [options.method="GET"]
 * @param {*}      [options.body]    - se serializa a JSON y fija Content-Type.
 * @param {string} [options.token]   - JWT para Authorization: Bearer.
 * @param {string} [options.baseUrl] - permite apuntar a otro origen.
 * @returns {Promise<{status:number, body:*, headers:Headers, method:string, url:string}>}
 */
export const apiFetch = async (pathAndQuery, options = {}) => {
  const { method = "GET", body, token, baseUrl = E2E_BASE_URL } = options;
  const url = `${baseUrl}${pathAndQuery}`;

  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    // Un "fetch failed" pelado no explica nada: la causa real casi siempre es que
    // el servidor bajo prueba no esta escuchando (ver globalSetup).
    throw new Error(
      `[e2e] No hubo respuesta de ${method} ${url}: ${error.message}. ` +
        "Verifica que el servidor este arriba y que la base de datos sea alcanzable."
    );
  }

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  return { status: response.status, body: parsed, headers: response.headers, method, url };
};

/**
 * Aserta el codigo de estado y, si no coincide, lanza un error CON la URL y el
 * cuerpo de la respuesta. `expect(status).toBe(200)` solo muestra dos numeros;
 * en E2E el cuerpo es lo que de verdad explica el fallo.
 * Devuelve la respuesta para encadenar: `const { body } = expectStatus(res, 200)`.
 *
 * @param {{status:number, body:*, method:string, url:string}} response
 * @param {number} expected
 * @returns {{status:number, body:*, method:string, url:string}}
 */
export const expectStatus = (response, expected) => {
  if (response.status !== expected) {
    throw new Error(
      `[e2e] ${response.method} ${response.url} devolvio HTTP ${response.status}, ` +
        `se esperaba ${expected}.\nCuerpo: ${JSON.stringify(response.body)}`
    );
  }
  return response;
};

// ---------------------------------------------------------------------------
// Identidad de la corrida (usuarios unicos y rastreables)
// ---------------------------------------------------------------------------

// Un run id por proceso: todos los usernames de la corrida comparten el sufijo,
// lo que hace trivial identificarlos en la BD durante la limpieza.
const RUN_ID = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
let userCounter = 0;

/** Genera un username unico con el prefijo obligatorio de la suite (`e2e_`). */
export const uniqueUsername = (label = "user") => {
  userCounter += 1;
  return `${USERNAME_PREFIX}${label}_${RUN_ID}_${userCounter}`;
};

/**
 * Decodifica el payload de un JWT SIN verificar la firma (base64url).
 * No se importa jsonwebtoken: la suite no usa dependencias del servidor.
 * @param {string} token
 * @returns {Object|null}
 */
export const decodeJwtPayload = (token) => {
  try {
    const [, payload] = String(token).split(".");
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
};

/**
 * Registra el jti de un token que la suite invalido con POST /auth/logout.
 * El globalTeardown borra esas filas de blacklisted_tokens: la tabla no tiene FK
 * a users, asi que el barrido por prefijo no la cubre. Se usa un archivo JSONL
 * porque los tests corren en un worker de Jest y el teardown en el proceso padre:
 * no comparten memoria.
 * @param {string} token
 */
const trackJti = (token) => {
  const payload = decodeJwtPayload(token);
  if (!payload?.jti) return;
  mkdirSync(TMP_DIR, { recursive: true });
  appendFileSync(TRACKED_JTIS_FILE, `${payload.jti}\n`);
};

// ---------------------------------------------------------------------------
// Flujo 1: autenticacion (registro, login, perfil, logout)
// ---------------------------------------------------------------------------

/** Contrasena valida segun user.validator.js (minimo 8 caracteres). */
export const TEST_PASSWORD = "Password123!";

/**
 * Crea un usuario NUEVO por REST (register) y devuelve su sesion (login).
 * Es el punto de entrada de todos los flujos: ninguna prueba depende del seed,
 * asi que la suite es repetible y no ensucia datos ajenos.
 *
 * @param {string} [label] - etiqueta legible incluida en el username.
 * @returns {Promise<{username:string, email:string, password:string, token:string, userId:number}>}
 */
export const createAuthenticatedUser = async (label = "user") => {
  const username = uniqueUsername(label);
  const email = `${username}@e2e.uno`;

  expectStatus(
    await apiFetch("/api/auth/register", {
      method: "POST",
      body: { username, email, password: TEST_PASSWORD },
    }),
    201
  );

  const loginResponse = expectStatus(
    await apiFetch("/api/auth/login", {
      method: "POST",
      body: { username, password: TEST_PASSWORD },
    }),
    200
  );

  const token = loginResponse.body.access_token;
  return {
    username,
    email,
    password: TEST_PASSWORD,
    token,
    userId: decodeJwtPayload(token)?.userId,
  };
};

/** Registro sin login: respuesta cruda para asertar validaciones y conflictos. */
export const registerUser = ({ username, email, password }) =>
  apiFetch("/api/auth/register", { method: "POST", body: { username, email, password } });

/** Login por REST: respuesta cruda para asertar credenciales invalidas. */
export const loginUser = (username, password) =>
  apiFetch("/api/auth/login", { method: "POST", body: { username, password } });

/** Logout por REST; rastrea el jti para limpiar blacklisted_tokens al final. */
export const logoutUser = async (token) => {
  const response = await apiFetch("/api/auth/logout", { method: "POST", token });
  if (response.status === 200) trackJti(token);
  return response;
};

// ---------------------------------------------------------------------------
// Flujo 2: ciclo de vida de la sesion de juego (sala -> lista -> inicio -> fin)
// ---------------------------------------------------------------------------

/** Crea una sala y devuelve su game_id (201). */
export const createGame = async (token, { title = "E2E Game", maxPlayers = 4 } = {}) => {
  const response = await apiFetch("/api/games", {
    method: "POST",
    token,
    body: { title, maxPlayers },
  });
  expectStatus(response, 201);
  return response.body.game_id;
};

/** Une al usuario autenticado a la sala (200). */
export const joinGame = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/join`, { method: "POST", token });

/** Marca "listo" al usuario autenticado (200, H35). */
export const readyUp = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/ready`, { method: "POST", token });

/** Quita el "listo" (200, H35). */
export const unreadyUp = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/unready`, { method: "POST", token });

/** Inicia la partida; solo el creador puede (200). */
export const startGame = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/start`, { method: "POST", token });

/** Reparte las cartas (200, Req. 1). `body` opcional: { cardsPerPlayer }. */
export const dealCards = (gameId, token, body) =>
  apiFetch(`/api/games/${gameId}/deal`, { method: "POST", token, body });

/** Abandona la partida (200, H36). */
export const leaveGame = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/leave`, { method: "POST", token });

/** Finaliza la partida sin ganador; solo el creador (200). */
export const endGame = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/end`, { method: "POST", token });

// ---------------------------------------------------------------------------
// Flujo 5: consultas de estado (solo lectura, observabilidad de la partida)
// ---------------------------------------------------------------------------

export const getState = (gameId) => apiFetch(`/api/games/${gameId}/state`);
export const getPlayers = (gameId) => apiFetch(`/api/games/${gameId}/players`);
export const getCurrentPlayer = (gameId) => apiFetch(`/api/games/${gameId}/current-player`);
export const getTopCard = (gameId) => apiFetch(`/api/games/${gameId}/top-card`);
export const getScores = (gameId) => apiFetch(`/api/games/${gameId}/scores`);
export const getHistory = (gameId) => apiFetch(`/api/games/${gameId}/history`);
export const getGameById = (gameId) => apiFetch(`/api/games/${gameId}`);

/** Mano PRIVADA del jugador autenticado (Req. 9): exige su token. */
export const getHand = (gameId, token) => apiFetch(`/api/games/${gameId}/hand`, { token });

/** Leaderboard agregado desde PostgreSQL (Req. 11): exige token y va cacheado. */
export const getLeaderboard = (token) => apiFetch("/api/stats/leaderboard", { token });

/**
 * Todos los scores persistidos en PostgreSQL (H23: exige token).
 * Se usa para verificar el EFECTO SECUNDARIO del fin de partida directamente en
 * la base de datos, sin depender del LIMIT 10 del leaderboard.
 */
export const getAllScores = (token) => apiFetch("/api/scores", { token });

// ---------------------------------------------------------------------------
// Flujo 3: acciones de turno
// ---------------------------------------------------------------------------

/**
 * Juega una carta (Req. 2). `chosenColor` es obligatorio para los comodines
 * (H28): el servidor responde 400 si un wild llega sin color elegido.
 */
export const playCard = (gameId, token, card, chosenColor) =>
  apiFetch(`/api/games/${gameId}/play`, {
    method: "POST",
    token,
    body: chosenColor ? { ...card, chosenColor } : { ...card },
  });

/** Roba una carta del mazo (Req. 3): solo si no hay ninguna jugable. */
export const drawCard = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/draw`, { method: "POST", token });

/** Declara UNO al quedar con 1 carta (Req. 4). */
export const sayUno = (gameId, token) =>
  apiFetch(`/api/games/${gameId}/uno`, { method: "POST", token });

/** Desafia a quien quedo con 1 carta sin declarar (Req. 5). */
export const challengeUno = (gameId, token, challengedUserId) =>
  apiFetch(`/api/games/${gameId}/challenge-uno`, {
    method: "POST",
    token,
    body: { challengedUserId },
  });

// ---------------------------------------------------------------------------
// Oraculo propio de las reglas UNO
// ---------------------------------------------------------------------------
// Implementacion INDEPENDIENTE de las reglas, derivada del enunciado del juego y
// NO del codigo del servidor. Su proposito es doble:
//   1. Que el test sepa que carta es legal jugar sin pedirselo al SUT.
//   2. Contrastar lo observado con lo que las reglas dictan (p. ej. de quien es
//      el turno despues de un skip).
// Si el test importara la logica del servidor para decidir su propia jugada, se
// estaria probando a si mismo y un bug de logica pasaria desapercibido.
//
// Domino del mazo estandar (108 cartas): numeros "0".."9", acciones
// "skip"/"reverse"/"draw2" y comodines "wild"/"wild4" (color "wild").

export const CARD_COLORS = ["red", "blue", "green", "yellow"];
export const WILD_VALUES = new Set(["wild", "wild4"]);
/** Cartas que hacen perder el turno al jugador siguiente. */
export const SKIP_VALUES = new Set(["skip", "draw2", "wild4"]);
/** Penalidad de robo por carta (draw2 = 2 cartas, wild4 = 4). */
export const PENALTY_BY_VALUE = { draw2: 2, wild4: 4 };

/** Puntaje UNO estandar de una carta: numeros valen su numero. */
export const cardPoints = (card) => {
  const numeric = Number.parseInt(card.value, 10);
  if (!Number.isNaN(numeric)) return numeric;
  return WILD_VALUES.has(card.value) ? 50 : 20; // skip, reverse, draw2
};

/**
 * Regla de jugabilidad: coinciden COLOR, NUMERO o SIMBOLO; los comodines son
 * siempre jugables. Sobre un comodin en la pila manda el color activo elegido.
 * @param {{color,value}} card
 * @param {{color,value}|null} topCard
 * @param {string|null} [activeColor]
 * @returns {boolean}
 */
export const isPlayable = (card, topCard, activeColor = null) => {
  if (card.color === "wild") return true;
  if (!topCard) return true;
  if (topCard.color === "wild") return activeColor ? card.color === activeColor : true;
  return card.color === topCard.color || card.value === topCard.value;
};

/** Primera carta jugable de la mano, o null si no hay ninguna (hay que robar). */
export const firstPlayable = (hand, topCard, activeColor = null) =>
  hand.find((card) => isPlayable(card, topCard, activeColor)) ?? null;

/**
 * Color a elegir al jugar un comodin: el de la primera carta no-comodin de la
 * mano (juega a favor de lo que el jugador podra tirar despues); si la mano solo
 * tiene comodines, "red".
 */
export const chooseColor = (hand) =>
  hand.find((card) => card.color !== "wild")?.color ?? "red";

/**
 * Replica del avance de turno (independiente del servidor): skip/draw2/wild4
 * saltan al siguiente (paso 2); reverse invierte el sentido y avanza 1; el resto
 * avanza 1. El "+ playerCount" evita indices negativos en sentido antihorario.
 * @returns {{index:number, direction:number}}
 */
export const nextTurn = (index, direction, playerCount, playedCard = null) => {
  const step = SKIP_VALUES.has(playedCard?.value) ? 2 : 1;
  const nextDirection = playedCard?.value === "reverse" ? -direction : direction;
  return {
    index: (index + step * nextDirection + playerCount) % playerCount,
    direction: nextDirection,
  };
};

// ---------------------------------------------------------------------------
// Mazo determinista (escenarios reproducibles)
// ---------------------------------------------------------------------------
// POST /api/games/:id/deal acepta el mazo en el body (punto de inyeccion por
// DIP del service). La suite lo usa para CONSTRUIR un escenario exacto en vez de
// depender de un barajado aleatorio: sin esto, probar el efecto de un skip o de
// un draw2 seria imposible de forma estable.

/**
 * Convierte la notacion compacta "color:value" en cartas { color, value }.
 * @param {string[]} entries - p. ej. ["red:0", "blue:skip", "wild:wild4"]
 * @returns {Array<{color:string,value:string}>}
 */
export const deckFrom = (entries) =>
  entries.map((entry) => {
    const [color, value] = String(entry).split(":");
    return { color, value };
  });

/**
 * Rellena un mazo hasta `size` cartas con numeros de colores rotatorios, para
 * que el mazo restante alcance a cubrir repartos y penalidades sin que el test
 * dependa de su contenido exacto.
 * @param {Array<{color,value}>} initial
 * @param {number} size
 * @returns {Array<{color,value}>}
 */
export const padDeck = (initial, size) => {
  const filled = [...initial];
  let seed = 1;
  while (filled.length < size) {
    filled.push({ color: CARD_COLORS[seed % CARD_COLORS.length], value: String(seed % 10) });
    seed += 1;
  }
  return filled;
};

/**
 * Orden en que el reparto consume el mazo: una carta a cada jugador por ronda,
 * `cardsPerPlayer` rondas, y la carta siguiente del mazo restante queda como
 * superior de la pila de descarte.
 *
 * @param {number} playerCount
 * @param {number} cardsPerPlayer
 * @param {Array<Array<{color,value}>>} handsByPlayer - mano deseada de cada jugador.
 * @param {{color,value}|null} [topCard] - carta superior deseada del descarte.
 * @param {Array<{color,value}>} [rest] - resto del mazo (robos y penalidades).
 * @returns {Array<{color,value}>} mazo listo para enviar a POST /deal.
 */
export const buildDealDeck = (playerCount, cardsPerPlayer, handsByPlayer, topCard = null, rest = []) => {
  const deck = [];
  for (let round = 0; round < cardsPerPlayer; round += 1) {
    for (let player = 0; player < playerCount; player += 1) {
      const card = handsByPlayer[player]?.[round];
      if (!card) {
        throw new Error(`[e2e] escenario incompleto: falta la carta ${round} del jugador ${player}`);
      }
      deck.push(card);
    }
  }
  if (topCard) deck.push(topCard);
  return [...deck, ...rest];
};

// ---------------------------------------------------------------------------
// Orquestadores de escenario
// ---------------------------------------------------------------------------
// Encapsulan la preparacion repetitiva (registrar N usuarios, crear sala, unirse,
// marcarse listos, iniciar y repartir) para que cada test declare SOLO lo que lo
// hace unico. Sin esto, cada flujo arrancaria con 20 lineas identicas de setup.

/**
 * Lee el estado publico de la partida y lo devuelve ya asertado (200).
 * Expone: current_player (username), direction, players (mapa username ->
 * { cards, uno_called }), top_card, active_color, deck_remaining, winner,
 * scores y turn_history.
 * @returns {Promise<Object>} campo `data` de la respuesta.
 */
export const readState = async (gameId) => {
  const response = await getState(gameId);
  expectStatus(response, 200);
  return response.body;
};

/** Mano privada del jugador, ya asertada (200). */
export const readHand = async (gameId, token) => {
  const response = await getHand(gameId, token);
  expectStatus(response, 200);
  return response.body.hand;
};

/**
 * Crea una partida LISTA PARA JUGAR con `playerCount` jugadores reales:
 * registro + login de cada uno, creacion de la sala, union, "listo" de todos,
 * inicio por el creador y reparto.
 *
 * @param {Object} [options]
 * @param {number} [options.playerCount=3]     - 3 jugadores: permite observar
 *        skip/reverse (con 2 el efecto es degenerado).
 * @param {number} [options.maxPlayers=4]
 * @param {number} [options.cardsPerPlayer=7]  - reparto estandar de UNO.
 * @param {Array}  [options.deck]              - mazo determinista (escenarios).
 * @param {boolean} [options.deal=true]        - false deja la sala iniciada sin repartir.
 * @returns {Promise<{gameId:number, players:Array<{username,email,token,userId}>, creator:Object}>}
 */
export const setupGame = async ({
  playerCount = 3,
  maxPlayers = 4,
  cardsPerPlayer = 7,
  deck,
  deal = true,
  title = "E2E Game",
} = {}) => {
  const players = [];
  for (let index = 0; index < playerCount; index += 1) {
    // eslint-disable-next-line no-await-in-loop -- el orden de registro define el
    // orden de turno (joinedAt ASC), que es justo lo que el escenario necesita.
    players.push(await createAuthenticatedUser(`p${index + 1}`));
  }

  const [creator, ...rest] = players;
  const gameId = await createGame(creator.token, { title, maxPlayers });

  for (const player of rest) {
    expectStatus(await joinGame(gameId, player.token), 200);
  }

  // Todos deben estar listos (H35): startGame exige areAllPlayersReady.
  for (const player of players) {
    expectStatus(await readyUp(gameId, player.token), 200);
  }

  expectStatus(await startGame(gameId, creator.token), 200);

  if (deal) {
    const dealBody = { cardsPerPlayer, ...(deck ? { deck } : {}) };
    expectStatus(await dealCards(gameId, creator.token, dealBody), 200);
  }

  return { gameId, players, creator };
};

/**
 * Juega UN turno legal completo del jugador que tiene el turno segun el servidor:
 * consulta el estado, obtiene su mano privada, elige la primera carta jugable con
 * el oraculo propio y la juega (o roba si no tiene ninguna). Si al jugar queda con
 * una sola carta, declara UNO (Req. 4) para no ser desafiable.
 *
 * @returns {Promise<{player:Object, action:"play"|"draw", card:*, response:*, stateBefore:Object}>}
 */
export const playCurrentTurn = async (gameId, players) => {
  const stateBefore = await readState(gameId);
  const currentUsername = stateBefore.current_player;
  const player = players.find((candidate) => candidate.username === currentUsername);
  if (!player) {
    throw new Error(
      `[e2e] el estado reporta como turno de "${currentUsername}", que no pertenece a la partida`
    );
  }

  const hand = await readHand(gameId, player.token);
  const card = firstPlayable(hand, stateBefore.top_card, stateBefore.active_color);

  if (!card) {
    const response = await drawCard(gameId, player.token);
    expectStatus(response, 200);
    return { player, action: "draw", card: response.body.card, response, stateBefore };
  }

  const isWild = card.color === "wild";
  const response = await playCard(gameId, player.token, card, isWild ? chooseColor(hand) : undefined);
  expectStatus(response, 200);

  // Req. 4: con 1 carta en mano hay que declarar UNO; si no, queda desafiable y
  // el siguiente turno podria penalizarlo, rompiendo la determinacion del test.
  const stateAfter = await readState(gameId);
  if (stateAfter.players[player.username]?.cards === 1) {
    await sayUno(gameId, player.token);
  }

  return { player, action: "play", card, response, stateBefore };
};

/**
 * Conduce la partida hasta que alguien gana (o hasta `maxTurns` como guarda de
 * seguridad contra bucles infinitos si una regla de avance fallara).
 *
 * @param {number} gameId
 * @param {Array} players
 * @param {number} [maxTurns=400] - 108 cartas alcanzan con holgura para 3 jugadores.
 * @returns {Promise<{winnerUsername:string|null, turns:number, finalResponse:*, finalState:Object}>}
 */
export const playUntilGameOver = async (gameId, players, maxTurns = 400) => {
  let turns = 0;
  let finalResponse = null;

  while (turns < maxTurns) {
    turns += 1;
    // eslint-disable-next-line no-await-in-loop -- cada turno depende del anterior:
    // el juego es inherentemente secuencial y paralelizarlo seria invalido.
    const turn = await playCurrentTurn(gameId, players);
    finalResponse = turn.response;

    if (turn.response.body?.game_over) {
      const finalState = await readState(gameId);
      return { winnerUsername: finalState.winner, turns, finalResponse, finalState };
    }
  }

  throw new Error(`[e2e] la partida no termino en ${maxTurns} turnos (posible bucle de turnos)`);
};


