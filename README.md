# UNO Capstone — Backend Funcional en Node.js

[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-339933?logo=nodedotjs&logoColor=white)](package.json)
[![Express.js](https://img.shields.io/badge/Express.js-v5.x-000000?logo=express&logoColor=white)](package.json)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?logo=javascript&logoColor=black)](package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-v15%2B-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Sequelize](https://img.shields.io/badge/Sequelize-ORM-52B0E7?logo=sequelize&logoColor=white)](package.json)



[![Tests](https://img.shields.io/badge/tests-622%20%7C%2045%20suites-blue)](package.json)
[![Coverage](https://img.shields.io/badge/coverage->80%25-brightgreen)](sonar-project.properties)
[![Jest Tests](https://img.shields.io/badge/testing-Jest-C21325?logo=jest&logoColor=white)](package.json)
[![HTTP Testing](https://img.shields.io/badge/HTTP_Tests-Supertest-28A745)](package.json)

[![Quality gate status](https://sonarcloud.io/api/project_badges/measure?project=programming-4_uno-capstone&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=programming-4_uno-capstone)


Proyecto final de Programacion 4. Backend REST para una version digital del juego de
cartas **UNO**, aplicando principios de **programacion funcional**, **SOLID** y
**testing estructurado** con Node.js + Express + Sequelize + PostgreSQL.

---

## Stack tecnologico

| Categoria | Tecnologia | Uso |
|---|---|---|
| Runtime | Node.js 18+ | Ejecucion del servidor |
| Framework | Express 5 | Enrutamiento y middleware HTTP |
| ORM | Sequelize 6 | Definicion de modelos y consultas |
| Base de datos | PostgreSQL | Persistencia relacional |
| Auth | `jsonwebtoken` + `bcryptjs` | JWT (sign/verify/jti) + hash de passwords |
| Cache | Memoizacion propia | `createCache` LRU + middleware `memoize` (filters/pipes/accumulators) |
| FP | Ramda | `R.map`, `R.allPass`, currying, point-free |
| Testing | Jest + Supertest | Unitarios, integracion, coverage |
| CI/CD | GitLab CI + SonarCloud | Build → test → coverage → publish |

---

## Arquitectura de tres capas

El proyecto sigue una separacion estricta: cada capa solo conoce a la inmediatamente
inferior. Esto permite testear cada capa en **aislamiento total** y reemplazar una sin
tocar las demas (DIP).

```mermaid
flowchart LR
    A[HTTP Request] --> B[Express / Routes]
    B --> C[Controller]
    C --> D[Service]
    D --> E[Validator]
    D --> F[Repository]
    F --> G[Sequelize Model]
    G --> H[(PostgreSQL)]
```

```
src/
├── validators/     → Funciones puras de validacion (sin I/O)
├── errors/         → Errores de dominio + mapeo a HTTP (OCP)
├── middlewares/    → Auth JWT (verify + blacklist jti), errores, cache LRU configurable
├── models/         → Definicion de entidades (Sequelize)
├── repositories/   → Acceso a datos (unica capa que habla con Sequelize)
├── services/       → Logica de negocio (orquesta: valida → repositorio → respuesta)
├── controllers/    → Traduccion HTTP ↔ negocio (sin reglas, sin DB)
├── routes/         → Definicion de endpoints
├── config/         → Variables de entorno, conexion DB, seed, config de cache JSON
├── app.js          → Configuracion de Express + error handler centralizado
└── server.js       → Punto de entrada: conecta DB, ejecuta seed, levanta servidor
```

---

## Base de datos

8 tablas con restricciones de integridad (FK, UNIQUE, ENUM). El seed (`docs/seed.sql`)
puebla datos de prueba al arrancar en desarrollo.

```mermaid
erDiagram
    users ||--o{ players : "userId (1:1)"
    users ||--o{ games : "creatorId"
    users ||--o{ game_players : "participates"
    games ||--o{ game_players : "has"
    games ||--o{ cards : "contains"
    games ||--o{ scores : "tracks"
    players ||--o{ scores : "earns"
    users ||--o{ blacklisted_tokens : "revokes jti"

    users {
        serial id PK
        varchar username UK
        varchar email UK
        varchar password
    }
    players {
        serial id PK
        varchar name
        int age
        varchar email UK
        int userId FK
    }
    games {
        serial id PK
        varchar title
        enum status "waiting|active|finished"
        int maxPlayers
        int creatorId FK
    }
    game_players {
        serial id PK
        int gameId FK
        int userId FK
        boolean isReady
        timestamp joinedAt
    }
    cards {
        serial id PK
        enum color "red|yellow|green|blue|wild"
        varchar value
        int gameId FK
    }
    scores {
        serial id PK
        int score
        int playerId FK
        int gameId FK
        timestamp timestamp
    }
    blacklisted_tokens {
        serial id PK
        varchar jti UK
        timestamp expiresAt
    }
```

El seed inserta IDs explicitos. Para evitar colisiones de secuencia en registros
posteriores, el SQL cierra con `SELECT setval(...)` por cada tabla — sincroniza las
secuencias de PostgreSQL al valor maximo real.

### Estado de la partida en curso: memoria + snapshot final (Fase 2)

El estado mutable de una partida activa (mano de cada jugador, mazo, pila de descarte,
historial de turnos, turno actual) NO se persiste en PostgreSQL. Vive en memoria en
`src/repositories/game-state.repository.js` (un `Map<gameId, state>`).

**Por que memoria y no JSONB:**

1. **Frecuencia:** cada jugada (Req. 2-7) lee y escribe este estado varias veces;
   en memoria es O(1) y sin round-trip a la BD.
2. **Vida corta:** la partida en curso no necesita sobrevivir a un reinicio del
   servidor; solo interesa el RESULTADO final.
3. **Simplicidad:** evita migraciones con columnas JSONB y su sincronizacion.
4. **Coherencia:** los resultados finales YA se persisten en `games`, `scores` y
   `cards` (historico) con los repositorios existentes.

Es la unica excepcion a "repository = persistencia en BD": el repositorio sigue siendo
la unica capa que conoce y manipula el estado, preservando la arquitectura de 3 capas.

---

## Ciclo de vida de una request

Cada peticion recorre el pipeline completo. La autenticacion JWT ocurre a nivel de
middleware; la validacion de datos es pura y ocurre en el service.

```mermaid
sequenceDiagram
    participant Cliente
    participant Route
    participant AuthMiddleware
    participant Controller
    participant Service
    participant Validator
    participant Repository
    participant Sequelize
    participant PostgreSQL

    Cliente->>Route: HTTP Request (con/sin Bearer token)
    Route->>AuthMiddleware: verificar JWT (si requiere auth)
    AuthMiddleware-->>Route: req.user { userId, username, email, jti }
    Route->>Controller: req.user + req.body/params
    Controller->>Service: datos normalizados
    Service->>Validator: validar datos
    Validator-->>Service: { isValid, errors }
    alt validacion falla
        Service-->>Controller: { success: false, errors }
        Controller-->>Cliente: 400
    else validacion OK
        Service->>Repository: operacion CRUD
        Repository->>Sequelize: consulta
        Sequelize->>PostgreSQL: SQL
        PostgreSQL-->>Sequelize: resultado
        Sequelize-->>Repository: instancia
        Repository-->>Service: objeto plano (toJSON)
        Service-->>Controller: { success: true, data }
        Controller-->>Cliente: 200/201/204
    end
```

---

## Endpoints

7 dominios organizados igual que `src/routes/`, `src/services/` y la coleccion de
Postman. Todos los ejemplos detallados de request/response estan en
`docs/UNO-Capstone.postman_collection.json`.

### Auth — `/api/auth`

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `POST` | `/auth/register` | Registrar usuario | 201 / 400 / 409 |
| `POST` | `/auth/login` | Iniciar sesion, devuelve JWT | 200 / 401 |
| `POST` | `/auth/logout` | Revocar token (blacklist jti) 🔒 | 200 / 401 |
| `GET` | `/auth/profile` | Perfil del usuario autenticado 🔒 | 200 / 404 |

🔒 = requiere `Authorization: Bearer <token>`

### Players — `/api/players`

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `POST` | `/players` | Crear jugador | 201 / 400 |
| `GET` | `/players` | Listar jugadores | 200 |
| `GET` | `/players/:id` | Obtener jugador por id | 200 / 404 |
| `PUT` | `/players/:id` | Actualizar jugador | 200 / 400 / 404 |
| `DELETE` | `/players/:id` | Eliminar jugador | 204 / 404 |

### Games — `/api/games`

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `GET` | `/games` | Listar juegos | 200 |
| `GET` | `/games/:id` | Obtener juego por id | 200 / 404 |
| `PUT` | `/games/:id` | Actualizar juego | 200 / 400 / 404 |
| `DELETE` | `/games/:id` | Eliminar juego | 204 / 404 |

### Game Sessions — `/api/games` (requieren auth)

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `POST` | `/games` | Crear juego (creador se une automaticamente) 🔒 | 201 / 400 / 401 |
| `POST` | `/games/:id/join` | Unirse a un juego `waiting` 🔒 | 200 / 401 / 404 / 409 |
| `POST` | `/games/:id/ready` | Marcarse como listo 🔒 | 200 / 401 / 404 |
| `POST` | `/games/:id/start` | Iniciar (solo creador, >= 2 players, todos ready) 🔒 | 200 / 401 / 403 / 409 |
| `POST` | `/games/:id/leave` | Abandonar juego 🔒 | 200 / 401 / 404 / 409 |
| `POST` | `/games/:id/end` | Finalizar (solo creador, juego activo) 🔒 | 200 / 401 / 403 / 409 |
| `POST` | `/games/:id/deal` | Repartir cartas a los jugadores de un juego activo (Req. 1) 🔒 | 200 / 401 / 400 / 404 / 409 |
| `POST` | `/games/:id/play` | Jugar una carta válida (Req. 2) 🔒 | 200 / 401 / 400 / 403 / 409 |
| `POST` | `/games/:id/draw` | Robar una carta si no hay jugadas válidas (Req. 3) 🔒 | 200 / 401 / 403 / 409 |
| `POST` | `/games/:id/uno` | Decir UNO cuando te queda 1 carta (Req. 4) 🔒 | 200 / 401 / 400 / 409 |
| `POST` | `/games/:id/challenge-uno` | Desafiar a quien no dijo UNO (Req. 5) 🔒 | 200 / 401 / 400 / 409 |

Al unirse o crear juego, se auto-crea un perfil `Player` vinculado al usuario si no
existe (`ensurePlayerForUser`).

`POST /games/:id/deal` reparte `cardsPerPlayer` (default 7) cartas a cada jugador del
juego usando `dealCardsRecursively` en `src/services/deck.service.js` (recursion). Crea
el estado de la partida en memoria (mano, mazo, pila de descarte, historial y turno)
para los requerimientos 1-12 de la Fase 2. Body opcional: `{ "cardsPerPlayer": 7 }`.

`POST /games/:id/play` recibe `{ "color": "red", "value": "5" }` y valida la jugada con
`isCardPlayable` (`src/validators/card-play.validator.js`, función pura): debe coincidir
color, número o símbolo con la carta superior, o ser comodín. Solo juega el jugador en
turno (403 si no), solo cartas que tiene en la mano (400 si no) y solo sobre una partida
ya repartida (409). Al jugar, la carta pasa al descarte y el turno avanza
(`src/services/turn.service.js`).

`POST /games/:id/draw` roba una carta del mazo SOLO cuando el jugador en turno no tiene
ninguna carta jugable. La detección usa el generador `findPlayableCards` (Req. 3):
recorre la mano con `yield` y se corta en el primer hallazgo sin recorrer el resto
(iteración perezosa). Si el mazo se agota, se recicla la pila de descarte (excepto la
carta superior) como nuevo mazo mezclado con Fisher-Yates (`shuffleDeck` en
`src/services/deck.service.js`). Al robar, la carta entra a la mano y el turno avanza.

`POST /games/:id/uno` marca `unoCalled[player] = true` cuando al jugador autenticado le
queda exactamente 1 carta (400 si le quedan más). El monitoreo usa el generador
`monitorUnoCalls` (`src/services/uno-call.service.js`), que recorre los jugadores y
entrega con `yield` a quienes tienen 1 carta sin declarar — es la base del desafío
(Req. 5). Al jugar o robar una carta, la declaración se resetea automáticamente
(`unoCalled[player] = false`).

`POST /games/:id/challenge-uno` recibe `{ "challengedUserId": 2 }` y desafía a ese
jugador. Es válido si tiene exactamente 1 carta y no la declaró; si es válido, la
**penalidad** es robar 2 cartas. El robo reutiliza `applyDraw` (la misma mecánica de
`drawCard` del Req. 3) — DRY: no se duplica la lógica de reciclaje del mazo. La
penalidad no avanza el turno.

### Fin de turno (Req. 6)

Al terminar `playCard` o `drawCard`, el siguiente turno lo calcula la **función pura**
`endTurn(state, playedCard)` en `src/services/turn.service.js` (sin duplicar la lógica).
Reglas UNO estándar sobre el `currentIndex` (con dirección almacenada en el estado):
carta normal → avanza 1; **Skip** → avanza 2 (salta al siguiente); **Reverse** →
invierte la dirección (`1` horario / `-1` antihorario) y avanza 1; **Draw Two** y
**Wild Draw Four** → el siguiente jugador roba 2/4 cartas de penalidad y pierde el
turno (avanza 2). El avance es por módulo sobre `playersOrder`, sumando `n` para manejar
índices negativos.

### Fin de juego (Req. 7)

Si un jugador juega su **última carta** (mano vacía), la partida termina
automáticamente al final de `playCard`. `checkAndFinishGame` en
`src/services/game-status.service.js`:
1. Detecta al ganador con el **generador** `findWinner` (recorre jugadores y corta en el
   primer `hand.length === 0` — iteración perezosa).
2. Calcula el puntaje con funciones puras: `cardScore` (número = su valor;
   Skip/Reverse/Draw Two = 20; comodines = 50) y `calculateScores` (el ganador recibe la
   suma de las cartas de todos los demás).
3. Persiste `games.status = "finished"` y un `score` en la BD, y guarda el estado final
   (`winnerId`, `scores`) en memoria.

### Game State — `/api/games` (lectura publica)

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `GET` | `/games/:id/state` | Estado del juego; si hay partida en memoria (Req. 8) incluye turno, direccion, conteo de cartas, top card, historial y ganador | 200 / 404 |
| `GET` | `/games/:id/players` | Lista de jugadores del juego | 200 / 404 |
| `GET` | `/games/:id/current-player` | Jugador actual (el que se unio primero) | 200 / 404 |
| `GET` | `/games/:id/top-card` | Carta superior de la pila de descartes | 200 / 404 |
| `GET` | `/games/:id/scores` | Puntuaciones por jugador (Req. 11) | 200 / 404 |
| `GET` | `/games/:id/hand` | Mano del usuario autenticado 🔒 (Req. 9) | 200 / 401 / 404 / 409 |
| `GET` | `/games/:id/history` | Historial de movimientos de la partida (Req. 10) | 200 / 404 / 409 |

Los endpoints de Game State resuelven IDs a nombres de usuario: la DB guarda
`playerId`, la API devuelve `"alice": 120`. Esta traduccion ocurre en
`game-state.service.js`.

`GET /games/:id/current-player` y `GET /games/:id/top-card`: cuando hay una partida
repartida (estado en memoria) leen el jugador en turno real y la carta superior real
de la pila de descarte; sin partida en memoria, caen al comportamiento historico
(joinedAt / tabla `cards`). El orden de jugadores (`findPlayersByGame`) es por
`joinedAt` ASC, consistente con el turno del reparto.

`GET /games/:id/scores` (Req. 11): si la partida terminó en memoria devuelve el
puntaje del ganador desde el estado (fuente de verdad, consistente con `/state`); si no
hay partida finalizada, agrega los `scores` históricos de la BD agrupados por
username. Un juego sin puntajes aún devuelve `scores: {}` (vacío, no error).

`GET /games/:id/state` (Req. 8): cuando la partida ya fue repartida, extiende la
respuesta con el estado publico de la partida en memoria — `current_player`,
`direction` (1 horario / -1 antihorario), `players` con **conteo** de cartas y
`uno_called` (nunca las cartas ajenas, eso es Req. 9), `top_card`, `deck_remaining`,
`turn_history`, y `winner`/`scores` si termino.

`GET /games/:id/hand` (Req. 9): devuelve la mano (cartas reales) del usuario
autenticado. **Regla de autorización:** el service usa siempre `req.user.userId` del
token — nunca acepta un `player` del cliente —, así que es imposible ver manos ajenas.
409 si la partida no está repartida, 404 si el usuario no participa.

`GET /games/:id/history` (Req. 10): devuelve el historial de movimientos de la partida
en memoria, en orden cronológico (`turn_history`). Cada acción (jugar, robar, decir
UNO, desafiar) agrega una entrada con `appendToHistory` en
`src/repositories/game-state.repository.js` (push inmutable: crea un array nuevo, no
muta el original). El historial inicia vacío tras el reparto.

### WebSockets (Req. 12) — multijugador en tiempo real

`src/sockets/index.js` crea el servidor de **socket.io** sobre el mismo `httpServer` de
Express (se eligió socket.io por sus salas, middleware de auth y `fetchSockets`). La
conexión exige un token en el handshake (`{ auth: { token } }`), verificado con
`verifyToken` (la misma lógica JWT del HTTP, DRY). `src/sockets/game.socket.js` solo
**traduce eventos WS a los services** (DIP, como un controller HTTP).

| Evento (cliente → servidor) | Payload | Efecto |
|---|---|---|
| `join` | `gameId` | Se une a la sala `game:gameId`; emite `joined` y `player-joined` a la sala |
| `deal` | `{ gameId, options }` | Reparte cartas (Req. 1) → `cards-dealt` a la sala |
| `play-card` | `{ gameId, card }` | Juega una carta (Req. 2/6/7) → `card-played` a la sala |
| `draw-card` | `gameId` | Roba carta (Req. 3) → `card-drawn` a la sala |
| `say-uno` | `gameId` | Dice UNO (Req. 4) → `uno-said` a la sala |
| `challenge-uno` | `{ gameId, challengedUserId }` | Desafía (Req. 5) → `uno-challenged` a la sala |

Si un service falla, se emite `error` **solo** al socket emisor (con `statusCode` y
`errors`). El broadcast usa `notifyRoom` con `Promise.allSettled` (concurrencia: un
cliente lento no bloquea al resto).

### Payloads enriquecidos con estado público (integración con el frontend)

Los eventos `cards-dealt`, `card-played`, `card-drawn` y `uno-challenged` incluyen
ademas el **estado público resultante** (`withTurnInfo` en `game.socket.js`), para que
el frontend sincronice turno y mazo en vivo **sin polling a `GET /state`**:

| Campo | Descripción |
|---|---|
| `current_player` | Username del jugador en turno tras la acción (`null` si no aplica) |
| `direction` | Dirección del turno (`1` horario / `-1` antihorario) |
| `deck_remaining` | Cartas restantes en el mazo |
| `cards` | Conteo de cartas del jugador afectado (quien jugó/robó, el desafiado o quien repartió) |

Al terminar la partida (`game_over`), `endTurn` no avanza, así que `current_player`
sigue apuntando al ganador; el payload ya trae `winner`/`score` para que el frontend
muestre el modal de fin de partida.

```js
const socket = io("http://localhost:3000", { auth: { token: "<access_token>" } });
socket.emit("join", 2);
socket.on("card-played", (payload) => console.log(payload));
// { user_id, user, card, message, current_player, direction, deck_remaining, cards }
```

### Cards — `/api/cards`

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `POST` | `/cards` | Crear carta | 201 / 400 |
| `GET` | `/cards` | Listar cartas | 200 |
| `GET` | `/cards/:id` | Obtener carta por id | 200 / 404 |
| `PUT` | `/cards/:id` | Actualizar carta | 200 / 400 / 404 |
| `DELETE` | `/cards/:id` | Eliminar carta | 204 / 404 |

`color` acepta: `red`, `yellow`, `green`, `blue`, `wild`. `gameId` es obligatorio.

### Scores — `/api/scores`

| Metodo | Ruta | Descripcion | Status |
|---|---|---|---|
| `POST` | `/scores` | Registrar score | 201 / 400 |
| `GET` | `/scores` | Listar scores | 200 |
| `GET` | `/scores/:id` | Obtener score por id | 200 / 404 |
| `PUT` | `/scores/:id` | Actualizar score | 200 / 400 / 404 |
| `DELETE` | `/scores/:id` | Eliminar score | 204 / 404 |

`score` debe ser entero positivo. `playerId` y `gameId` son obligatorios con FK.
El registro historico usa `timestamp` en lugar de `createdAt`.

---

## Programacion Funcional

6 conceptos del paradigma funcional aplicados en el codigo. Cada uno se conecta
directamente a la teoria vista en clase.

### 1. Funciones puras (transparencia referencial)

> Misma entrada → misma salida. Sin efectos secundarios.

```js
// src/validators/card.validator.js:31
export const validateCardData = (data) => { ... }
// → devuelve { isValid, errors } sin tocar variables externas, sin I/O.
```

**Por que importa:** la funcion es reemplazable por su resultado en cualquier parte
del codigo sin cambiar el comportamiento. Esto la hace **testeable como caja negra**:
cero setup, cero mocks. Los 6 validadores del proyecto son puros por diseno.

### 2. Funciones de orden superior (HOF — patron Decorator en FP)

> Recibe una funcion como argumento o devuelve una funcion.

```js
// src/services/card.service.js:17
const toResult = async (operation) => {
  try { return { success: true, data: await operation() }; }
  catch (e) {
    if (e instanceof ForeignKeyViolationError) return { success: false, errors: [e.message] };
    throw e;
  }
};
```

**Por que importa:** `toResult` envuelve cualquier operacion async con manejo de
errores. Sin esta HOF, cada funcion del service repetiria el mismo `try/catch`.
Extrae el **cross-cutting concern** en un solo lugar — DRY sin repetir codigo. Es el
equivalente funcional del patron Decorator de OOP.

### 3. Aplicacion parcial y estilo point-free

> Ramda esta currificada: `R.map(fn)` ya es una funcion reusable.

```js
// src/repositories/player.repository.js:17
return R.map(toPlainObject, players);
// `R.map(toPlainObject)` por si solo ya es (list) => R.map(toPlainObject, list)
```

**Por que importa:** sin Ramda habria que escribir `(arr) => arr.map(fn)` manualmente
cada vez. La aplicacion parcial automatica elimina wrappers redundantes y habilita el
estilo **point-free**: codigo que describe QUE transformacion sin nombrar variables
intermedias. Los 5 repositorios usan el mismo patron.

### 4. Inmutabilidad

> No mutar estructuras existentes; crear nuevas.

```js
// src/repositories/player.repository.js:8
const toPlainObject = (instance) => instance.toJSON();
// toJSON() crea un objeto plano nuevo — la instancia Sequelize queda intacta
```

**Por que importa:** en un backend asincrono, entre `await` y `await` otro callback
puede ejecutarse. Si mutaras un objeto compartido, tendrias condiciones de carrera
logicas. `toJSON` + `R.map` garantizan que cada transformacion produce datos nuevos
sin tocar los originales. Ademas, `R.map` es declarativo: describe el resultado
deseado, no el proceso iterativo — menos codigo, menos bugs.

### 5. Composicion funcional (pipeline de capas)

> Funciones pequenas encadenadas donde la salida de una es la entrada de la siguiente.

```
routes → controller → service → validator/repository → model → DB
```

**Por que importa:** cada capa es una funcion que transforma datos y los pasa a la
siguiente. Ninguna capa depende de COMO funciona la siguiente, solo de su **contrato**
(firma de la funcion). Mockea el repository y el service funciona identico — eso es
**DIP en FP**: depender de abstracciones, no de implementaciones concretas.

### 6. Declarativo vs Imperativo

> Describir QUE resultado quiero, no COMO construirlo.

```js
// src/services/game-state.service.js:44 — declarativo con reduce
const first = participations.reduce((acc, p) =>
  new Date(p.joinedAt) < new Date(acc.joinedAt) ? p : acc
);

// src/validators/card.validator.js:24 — declarativo con Ramda
const isValidCard = R.allPass([isColorValid, isValuePresent, isGameIdPresent]);
```

**Por que importa:** el codigo declarativo es mas corto, mas legible y elimina la
gestion manual de estado intermedio (contadores, flags, acumuladores mutables).
`reduce` describe "el primer jugador por joinedAt"; un `for` describiria cada paso
de la iteracion.

### 7. Filters, pipes y acumuladores (memorizacion)

> Funciones de orden superior para cachear respuestas sin librerias externas.

```js
// src/middlewares/cache.js:20 — pipe compone funciones de izquierda a derecha
export const pipe = (...fns) => (input) =>
  fns.reduce((acumulador, fn) => fn(acumulador), input);

// src/middlewares/cache.js:59 — LRU con pipe + ACCUMULATOR (reduce)
const leastRecentlyUsed = pipe(
  (mapa) => Array.from(mapa.entries()),
  (pares) => pares.reduce((minimo, [key, entry]) =>
    entry.lastAccess < minimo[1].lastAccess ? [key, entry] : minimo)
);
```

**Por que importa:** la cache del middleware de memorizacion (ver seccion dedicada)
usa **filters** para descartar entradas expiradas, **pipes** para componer el
pipeline LRU y **accumulators** (`size`, `hits`, `misses`, `hitRate`) para medir su
efectividad. `createCache` en `src/middlewares/cache.js` implementa expiracion
(`maxAge`) y politica LRU (`max`) con programacion funcional pura.

---

## Testing

```mermaid
flowchart LR
    A[Unit Tests<br/>repositories] --> B[Unit Tests<br/>services]
    B --> C[Integration Tests<br/>controllers]
    C --> D[Coverage<br/>lcov.info]
    D --> E[SonarCloud<br/>quality gate]
```

### Estructura

```
test/
├── unit/
│   ├── repositories/    → Modelo Sequelize mockeado
│   ├── services/        → Repository mockeado
│   └── middlewares/     → Dependencias mockeadas
└── integration/
    └── controllers/     → Supertest + service mockeado
```

### Patron AAA

Cada test separa tres fases con comentarios:

```js
// test/unit/services/score.service.test.js
test("retorna error cuando el score es negativo", () => {
  // Arrange — preparar datos
  const scoreData = { playerId: 1, gameId: 1, score: -10 };

  // Act — ejecutar la funcion bajo prueba
  const result = validateScoreData(scoreData);

  // Assert — verificar resultado
  expect(result.isValid).toBe(false);
  expect(result.errors).toContain("El score debe ser un numero entero positivo.");
});
```

### Mocking ESM

Los `import` de ESM son estaticos — `jest.mock()` tradicional no funciona. Se usa
`jest.unstable_mockModule` + import dinamico:

```js
jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  createScore: jest.fn(),
  findAllScores: jest.fn(),
}));
const { createScore } = await import("../../../src/repositories/score.repository.js");
```

### Caja negra

Los tests validan el **contrato** (entrada → salida), no la implementacion interna.
Esto permite refactorizar el codigo sin tocar los tests: mientras la entrada y la
salida sean iguales, el test sigue en verde.

### Supertest vs Axios

| | Supertest | Axios |
|---|---|---|
| Que es | Libreria para testear servidores HTTP | Cliente HTTP para consumir APIs |
| Como funciona | Inyecta requests en el pipeline de Express **en memoria** | Hace requests HTTP reales a una URL |
| Requiere servidor corriendo | No — la app se levanta en memoria | Si — necesita `app.listen(puerto)` |
| Velocidad | Muy rapido (sin TCP) | Mas lento (handshake TCP real) |
| Puertos | No ocupa puertos | Riesgo de colisiones entre suites |

**¿Por que Supertest y no Axios?** Con 44 suites de test, si cada una tuviera que
hacer `app.listen()` y `server.close()`, tendriamos conflictos de puertos, setup
extra y tests mas lentos. Supertest es la herramienta estandar para testear
servidores Express. Axios es un cliente HTTP de proposito general — ideal para
frontends o llamadas entre backends, no para testear el propio servidor.

### Cobertura

```bash
npm test -- --coverage
# 622 tests en 45 suites
# Coverage: 97.7% statements / 98.15% lines / 88.33% branches
```

Jest genera `coverage/lcov.info`, consumido por **SonarCloud** en el pipeline de CI.
La configuracion esta en `sonar-project.properties`.

---

## CI/CD

```mermaid
flowchart LR
    A[Push] --> B[Build<br/>npm ci]
    B --> C[Test<br/>npm test -- --coverage]
    C --> D[SonarCloud<br/>quality gate]
    C --> E[Publish<br/>dist/uno-capstone.tar.gz]

    D -.-> F{main only}
    E -.-> G{main only}
```

Pipeline en `.gitlab-ci.yml` con 4 stages:

| Stage | Que hace | Corre en |
|---|---|---|
| `build` | `npm ci` + cache de `node_modules/` | MRs, develop, main |
| `test` | `npm test -- --coverage`, genera `coverage/lcov.info` | MRs, develop, main |
| `sonarcloud` | SonarScanner lee `lcov.info` y evalua quality gate | main |
| `publish` | Empaqueta `dist/uno-capstone.tar.gz` | main |

---

## Load Testing (Apache JMeter)

La API incluye planes de prueba de carga con **Apache JMeter** corriendo por Docker.
Validan correctitud, performance y estabilidad bajo presion real (100 usuarios
concurrentes).

### Ejecucion

```bash
# Todos los planes (6 planes, ~10 min)
docker compose --profile load-test up jmeter

# Un plan especifico
docker compose --profile load-test run jmeter jmeter -n \
  -t /jmeter/tests/01-auth-load.jmx \
  -l /jmeter/reports/results.jtl -e -o /jmeter/reports/report/

# Mas usuarios (override)
docker compose --profile load-test run jmeter jmeter -n \
  -t /jmeter/tests/01-auth-load.jmx -Jthreads=200 \
  -l /jmeter/reports/results.jtl -e -o /jmeter/reports/report/

# Ver reportes HTML
# Abrir: jmeter/reports/01-auth-report/index.html
```

### Planes de prueba

| Archivo | Escenario | Threads | Duration | Que valida |
|---|---|---|---|---|
| `01-auth-load.jmx` | Login masivo | 100 | 90s | Rate limiter, JWT, registro idempotente |
| `02-game-sessions-load.jmx` | Crear+unirse+start | 50 parejas | 120s | Concurrencia de sesiones, sin deadlocks |
| `03-gameplay-load.jmx` | Play/draw/UNO | 30 partidas | 120s | Estado en memoria, sin corrupcion |
| `04-read-endpoints-load.jmx` | Lecturas publicas | 100 | 60s | Caché LRU, performance N+1 fix |
| `05-cache-tracking-load.jmx` | Caché HIT/MISS + tracking | 50 | 90s | Caché funciona, tracking registra |
| `06-full-flow-load.jmx` | Flujo completo E2E | 20 | 180s | Register→login→play→finish |

### Metricas clave

- **Response Time**: P50, P90, P95, P99 (debe ser < 500ms para endpoints simples)
- **Throughput**: requests/segundo (debe mantener > 50 req/s)
- **Error Rate**: debe ser 0% para flujos normales (excepto rate limiter intencional)
- **Apdex Score**: >= 0.9 (satisfactorio)

### Diferencia con Grafana/Loki

| | JMeter | Grafana/Loki |
|---|---|---|
| **Que es** | Load testing (simula carga) | Observabilidad (monitorea en real) |
| **Cuando corre** | Antes de desplegar | 24/7 en produccion |
| **Pregunta** | "¿Cuanto aguanta la app?" | "¿Que esta pasando ahora?" |

---

## Logging y monitoreo (Req. 13)

Winston genera **logs JSON estructurados** (una linea parseable por evento) a consola
(`docker logs`) y a `logs/error-*.log` con **rotacion diaria** comprimida
(`winston-daily-rotate-file`, retencion configurable). Nivel via `LOG_LEVEL`
(`debug < info < warn < error`). El `morgan` de acceso HTTP tambien envia sus logs a
Winston (mismo flujo). El error handler registra con `logger.error` y responde el
status via `errorStatus` (SRP: registrar != decidir status).

### Stack de observabilidad: Grafana Loki + Promtail + Grafana

El `docker-compose.yml` incluye 3 servicios extra que llevan los logs de la API a
**Grafana** con **Loki** como almacen y **Promtail** como recolector:

```
uno-api (stdout JSON) --docker.sock--> promtail --> loki --> grafana (:3001)
```

- **Promtail** descubre el contenedor `uno-api` (via `/var/run/docker.sock`), parsea
  cada linea JSON (`level`, `message`, `timestamp`, `statusCode`) y etiqueta por
  `container` y `level`.
- **Loki** guarda los logs indexados (volumen `loki-data`, puerto `3100`).
- **Grafana** (http://localhost:3001, admin/admin) trae un **datasource Loki
  provisionado** y un **dashboard "UNO API Logs"** (logs generales, solo errores y
  volumen por nivel).

Consultas utiles en Grafana **Explore** (o API):

```logql
{container="uno-api"}                     # todos los logs
{container="uno-api", level="error"}      # solo errores
{container="uno-api", level="info"} |="games"   # logs de info que mencionan "games"
```

Opciones opcionales no implementadas: Prometheus + `prom-client` (metricas `/metrics`)
y Sentry (trazado de errores).

---

## Middleware de memorizacion (caché configurable)

Un middleware de **memorizacion** cachea las respuestas `GET` de la API para evitar
recalcularlas en solicitudes repetidas. Se implementa a mano (sin librerias externas)
con principios de programacion funcional: **filters** (descartar expirados), **pipes**
(componer el pipeline LRU) y **accumulators** (`reduce` para `size`, `hits`, `misses`,
`hitRate`).

| Archivo | Responsabilidad |
|---|---|
| `src/middlewares/cache.js` | Nucleo LRU: `createCache({ max, maxAge })` con expiracion y politica LRU |
| `src/middlewares/memoize.js` | Factory del middleware Express `memoize(config)` (HIT/MISS) |
| `src/config/cache.config.json` | Configuracion en JSON (`max`, `maxAge`, `methods`, `headers`) |
| `src/app.js` | Monta el middleware globalmente y expone `GET /api/cache-stats` |

### Configuracion (`src/config/cache.config.json`)

```json
{
  "max": 50,
  "maxAge": 30000,
  "methods": ["GET"],
  "headers": ["Authorization"]
}
```

- **`max`**: numero maximo de entradas en cache. Al alcanzarse, se elimina la entrada
  **menos recientemente usada** (LRU).
- **`maxAge`**: tiempo de vida (ms) de cada entrada. Cada **acceso** o actualizacion
  **reinicia** la expiracion.
- **`methods`**: metodos HTTP que se cachean (por defecto `GET`).
- **`headers`**: headers opcionales que participan en la clave de cache. Incluir
  `Authorization` separa las respuestas por usuario, evitando que datos autenticados
  (p. ej. `/auth/profile`, `/games/:id/hand`) se filtren entre usuarios; los GET
  publicos comparten una misma clave.

### Comportamiento

1. **Clave de cache**: `MÉTODO:URL` (incluye query string) + headers configurados.
2. **Hit**: se responde con la copia guardada y el header `X-Cache: HIT`; el
   controlador **no** se vuelve a ejecutar.
3. **Miss**: se marca `X-Cache: MISS` y se intercepta `res.send` (serializando objetos
   a JSON para evitar la recursion de Express 5) para guardar `body`, `statusCode` y
   `contentType`.
4. **Expiración**: al alcanzar `maxAge` la entrada se descarta (tambien via `prune()`).
5. **Estadisticas**: `GET /api/cache-stats` expone los acumuladores (hits/misses/size).

> **Nota:** en entorno de test (`NODE_ENV=test`) el middleware se desactiva
> (`enabled: false`) para que las suites de integracion no se contaminen con la cache.

---

## Docker

El repositorio incluye un `Dockerfile` optimizado (multi-stage, usuario no-root,
`npm ci --omit=dev`, HEALTHCHECK) y un `docker-compose.yml` que levanta el **stack
completo**: API + PostgreSQL + Grafana Loki/Promtail/Grafana.

```bash
docker compose up --build        # construye y levanta db + api + loki + promtail + grafana
docker compose logs -f api       # logs JSON (winston) en vivo
curl http://localhost:3000/health
# Grafana (logs): http://localhost:3001  (admin / admin)

# Detener (conserva los volumenes: pgdata, loki-data, grafana-data)
docker compose down
```

| Servicio | URL (host) | Descripcion |
|---|---|---|
| API (HTTP + WebSocket) | `http://localhost:3000` | La app |
| PostgreSQL | host `localhost:5433` | BD (el 5432 se deja libre por si hay Postgres local) |
| Grafana | `http://localhost:3001` | UI de logs (Loki) |
| Loki | `http://localhost:3100` | API de logs |

- `DB_SEED=true` por defecto: siembra alice/bob/carlos y los juegos 1/2 al arrancar
  (game 2 **sin scores**: los puntajes arrancan vacios para la partida UNO).
- Para produccion: `NODE_ENV=production DB_SEED=false docker compose up -d`.
- Los configs de observabilidad viven en `infra/` (loki/promtail/grafana provisioning).

> Guia paso a paso de como probar todo manualmente: ver
> `S:\JalaU\Programming llll\Guia-Pruebas-Manuales-UNO-Capstone.md`.

---

## Instalacion y uso

### Requisitos

- Node.js >= 18
- PostgreSQL (la DB se crea automaticamente al iniciar)

### Setup

```bash
# 1. Clonar e instalar
git clone <repo-url>
cd UNO-capstone
npm install

# 2. Configurar entorno
cp .env.example .env
# Editar .env con tus credenciales de PostgreSQL
# DB_SEED=true puebla datos de prueba al iniciar
# NODE_ENV=development habilita el seed

# 3. Levantar servidor
npm run dev
# → http://localhost:3000
# → GET /health para verificar
```

### Comandos

| Comando | Descripcion |
|---|---|
| `npm run dev` | Servidor con nodemon + seed automatico |
| `npm start` | Servidor en produccion |
| `npm test` | 622 tests (45 suites) |
| `npm test -- --coverage` | Tests + reporte de cobertura |
| `npx jest test/unit` | Solo tests unitarios |
| `npx jest test/integration` | Solo tests de integracion |

### Variables de entorno

| Variable | Default | Descripcion |
|---|---|---|
| `PORT` | `3000` | Puerto del servidor |
| `NODE_ENV` | `development` | Entorno (`development` habilita seed) |
| `JWT_SECRET` | `dev-secret` | Clave para firmar JWT |
| `JWT_EXPIRES_IN` | `1h` | Expiracion del token |
| `DB_SEED` | `false` | Si es `true` y `NODE_ENV=development`, trunca, recrea y siembra la BD |
| `DB_HOST` | `localhost` | Host de PostgreSQL |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `DB_NAME` | `uno_capstone` | Nombre de la base de datos |
| `DB_USER` | `postgres` | Usuario de PostgreSQL |
| `DB_PASSWORD` | `postgres` | Contrasena de PostgreSQL |
| `LOG_LEVEL` | `info` | Nivel del logger (debug/info/warn/error) |

### Postman

Importa `docs/UNO-Capstone.postman_collection.json` en Postman. La coleccion tiene 7
carpetas alineadas al seed:
- Auth (register, login, logout, profile)
- Players, Games, Cards, Scores (CRUD completo)
- Game Sessions (create, join, ready, start, leave, end)
- Game State (state, players, current-player, top-card, scores)

Usa la variable `{{baseUrl}}` (default: `http://localhost:3000/api`) y
`{{accessToken}}` (se asigna automaticamente al hacer login).
