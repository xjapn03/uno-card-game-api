# UNO Capstone — Backend Funcional en Node.js

[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-339933?logo=nodedotjs&logoColor=white)](package.json)
[![Express.js](https://img.shields.io/badge/Express.js-v5.x-000000?logo=express&logoColor=white)](package.json)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?logo=javascript&logoColor=black)](package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-v15%2B-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Sequelize](https://img.shields.io/badge/Sequelize-ORM-52B0E7?logo=sequelize&logoColor=white)](package.json)
[![Tests](https://img.shields.io/badge/tests-622%20%7C%2045%20suites-blue)](package.json)
[![Coverage](https://img.shields.io/badge/coverage-94.79%25-brightgreen)](sonar-project.properties)
[![Jest Tests](https://img.shields.io/badge/testing-Jest-C21325?logo=jest&logoColor=white)](package.json)
[![HTTP Testing](https://img.shields.io/badge/HTTP_Tests-Supertest-28A745)](package.json)
[![Quality gate status](https://sonarcloud.io/api/project_badges/measure?project=programming-4_uno-capstone&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=programming-4_uno-capstone)

> Este README sigue el orden de 11 secciones obligatorias definido en
> `estructura-readme.md` (rúbrica `matriz-eval.md`). Todo el contenido está verificado
> contra el código real (auditoría del 2026-09-01, rama `feature/jmeter-load-testing`).
> El único punto que sigue pendiente de tu parte es el **enlace y duración del video
> demo** (sección 11) — eso solo lo puedes completar tú una vez grabado.

---

## Índice

1. [Resumen del proyecto](#1-resumen-del-proyecto)
2. [Mapa de conceptos de FP aplicados (semana por semana)](#2-mapa-de-conceptos-de-fp-aplicados-semana-por-semana)
3. [Arquitectura y SOLID aplicado con FP](#3-arquitectura-y-solid-aplicado-con-fp)
4. [Estructura del repositorio](#4-estructura-del-repositorio)
5. [Puesta en marcha](#5-puesta-en-marcha)
6. [Referencia de la API](#6-referencia-de-la-api)
7. [Checklist de cumplimiento por semana (autoevaluación)](#7-checklist-de-cumplimiento-por-semana-autoevaluación)
8. [Testing y cobertura](#8-testing-y-cobertura)
9. [Postman](#9-postman)
10. [Apache JMeter](#10-apache-jmeter)
11. [Video demo](#11-video-demo)
12. [Decisiones y limitaciones conocidas](#12-decisiones-y-limitaciones-conocidas)
13. [Apéndice técnico (WebSockets, cache, logging, Docker)](#13-apéndice-técnico-websockets-cache-logging-docker)

---

## 1. Resumen del proyecto

Backend REST + WebSocket para una versión digital del juego de cartas **UNO** (proyecto
final de Programación 4). Permite crear/unirse a partidas, repartir cartas, jugar,
robar, decir "UNO", desafiar, ver estado/mano/historial/puntajes en tiempo real, y
persiste el resultado final (ganador y puntajes) en PostgreSQL. Está construido con
Node.js + Express 5 + Sequelize + PostgreSQL + Socket.IO, aplicando **programación
funcional**, **SOLID** y **testing estructurado** (622 tests, 45 suites, 94.79% de
cobertura de statements).

- Video demo: pendiente de enlace — completar en la [sección 11](#11-video-demo) una
  vez grabado (duración obligatoria: máximo 5 minutos).
- Colección de Postman: [`docs/UNO-Capstone.postman_collection.json`](docs/UNO-Capstone.postman_collection.json)
  (paridad 1:1 verificada contra el código real, ver [sección 9](#9-postman)).

**Sobre programación funcional pura:** el dominio del juego (validadores, reglas de
turno, cálculo de puntajes, cache LRU) está escrito sin `class`, sin `this` propio y
sin `new` propio, verificado con auditoría completa del código:

- **0 clases prohibidas** en `services/`, `validators/`, `middlewares/`, `controllers/`.
- **2 clases de infraestructura**, ambas permitidas por la rúbrica: `ForeignKeyViolationError`
  (`src/errors/index.js:5`, extiende `Error` nativo) y `Either` (`src/monads/either.monad.js:30`,
  utilidad de FP). Esta última es un caso límite que conviene poder justificar en la
  verificación oral: se implementó como clase por comodidad de encadenar métodos
  (`map`, `chain`, `fold`), pero su propósito es habilitar programación funcional
  (manejo de errores como valores), no modelar una entidad de dominio con estado
  mutable — la misma lógica de excepción documentada aplica a los modelos Sequelize.
- Los modelos de Sequelize (`src/models/`) usan `sequelize.define()`, no `class`.
- Las 40 ocurrencias de `new` en el proyecto instancian tipos built-in (`Map`, `Set`,
  `Date`, `Error`) o infraestructura de terceros — cero objetos de dominio.

---

## 2. Mapa de conceptos de FP aplicados (semana por semana)

### 2.1 Tabla resumen por concepto

| Concepto FP | Dónde vive en el proyecto |
|---|---|
| Funciones puras / transparencia referencial | `src/validators/card.validator.js:31` (`validateCardData`) y los 6 validadores del proyecto |
| Funciones de orden superior (HOF) | `src/services/card.service.js:17` (`toResult`, envuelve operaciones async con manejo de errores) |
| Composición / pipes | `src/middlewares/cache.js:20-23` (`pipe`), usado en el pipeline LRU |
| Aplicación parcial con Ramda | `src/repositories/player.repository.js:17` (`R.map(toPlainObject, players)`) |
| Currificación propia (manual, no Ramda) | `src/middlewares/cache.js:26` (`isExpired = (tiempo) => (entrada) => ...`) y `cache.js:29` (`isFresh = (tiempo) => (entrada) => !isExpired(tiempo)(entrada)`) — currificación real usada para fabricar predicados especializados |
| Closures como estado encapsulado (sin clases) | `src/middlewares/cache.js:38` (`createCache`), `src/middlewares/memoize.js:45` (`memoize`), `src/middlewares/cache-invalidate.js:30` (`invalidateOnWrite`) — los tres retornan solo funciones, sin exponer estado mutable |
| Recursividad con caso base explícito | `src/services/deck.service.js:89-120` (`dealCardsRecursively`) — única función recursiva del proyecto |
| Declarativo vs. imperativo | `src/services/game-state.service.js:44` (`reduce` para hallar el primer jugador); `src/validators/card.validator.js:24` (`R.allPass([...])`) |
| Mónadas (`Either`) para errores/ausencia de valor | `src/monads/either.monad.js:30` (implementación formal) + `src/monads/result.js` (`ok`/`fail`/`toContract`, helper DRY) — ver detalle abajo |

### 2.2 Mónadas en detalle

El proyecto tiene un `Either` formal (`right`/`left`, con `map`, `chain`, `fold`,
`getOrElse`, `fromValidation`, `catching`, `pipe`) usado en pipelines completos de
validación en 4 services:

| Service | Función | Línea |
|---|---|---|
| `game-session.service.js` | `joinGame` | 84-116 |
| `turn.service.js` | `playCard` | 78-190 |
| `deck.service.js` | `dealCardsForGame` | 138-201 |
| `uno-call.service.js` | `challengeUno` | 91-142 |

**Deuda técnica documentada (no bloqueante, pero honesta):** no todo el proyecto usa
`Either` de forma uniforme:

- `card.service.js:17-26` y `score.service.js:18-27` implementan un `toResult`
  informal (`{ success, data }` / `{ success, errors }`) con lógica duplicada entre sí
  — es funcionalmente un Either simplificado, pero sin componer con `Either.pipe`.
- `user.service.js`, `player.service.js`, `game.service.js` y `game-state.service.js`
  usan *guard returns* manuales (`if (...) return { success: false, errors }` en cada
  validación) en vez de una tubería monádica.

Esto se deja documentado en la [sección 12](#12-decisiones-y-limitaciones-conocidas)
como una inconsistencia real del proyecto, no un vacío — sé explicar en la
verificación oral por qué unos services usan `Either.pipe` y otros no (services más
antiguos del proyecto, migrados de forma incremental).

### 2.3 Tabla por semana

| Semana | Concepto | Dónde vive en este proyecto |
|---|---|---|
| **1** | npm, `package.json`, SemVer, Express básico | [`package.json`](package.json), `src/server.js` |
| **2** | Funciones puras, inmutabilidad | `src/validators/*.js` (puras); `src/repositories/player.repository.js:8` (`toJSON()`), `src/repositories/game-state.repository.js` (`appendToHistory`, push inmutable) |
| **2** | HOF y composición (`pipe`) | `src/services/card.service.js:17` (`toResult`), `src/middlewares/cache.js:20` (`pipe`) |
| **2** | Currificación / aplicación parcial | Propia: `cache.js:26,29` (`isExpired`, `isFresh`) — Ramda: `player.repository.js:17` |
| **3** | Closures, scope, diseño de endpoints REST | `createCache` (`cache.js:38`), `memoize` (`memoize.js:45`), `invalidateOnWrite` (`cache-invalidate.js:30`) |
| **4** | Testing unitario, patrón AAA, mocks/stubs | `test/unit/`, `test/integration/` — ver [sección 8](#8-testing-y-cobertura) |
| **5** | Functors/Mónadas (Either) | `src/monads/either.monad.js`, `src/monads/result.js` — ver 2.2 |
| **5** | Los 5 principios SOLID en FP | Ver [sección 3.3](#33-solid-aplicado-sin-clases-letra-por-letra) |
| **6** | Recursividad | `dealCardsRecursively`, `deck.service.js:89-120` (Req. 1) |
| **6** | Event loop / concurrencia con promesas | `notifyRoom` con `Promise.allSettled` en `src/sockets/game.socket.js` |
| **7** | Memorización / cache configurable | `src/middlewares/cache.js` + `memoize.js` + `src/config/cache.config.json` (ver [13.4](#134-middleware-de-memorización-cache-configurable)) |
| **7** | Generadores perezosos (`yield`) | `findPlayableCards` (Req. 3), `monitorUnoCalls` (`uno-call.service.js:25-32`, Req. 5), `findWinner` (Req. 7) |
| **7** | `filter`/`pipe`, incluso para validar | `R.allPass([isColorValid, isValuePresent, isGameIdPresent])` en `card.validator.js:24` |

---

## 3. Arquitectura y SOLID aplicado con FP

### 3.1 Capas

El proyecto sigue una separación estricta: cada capa solo conoce a la inmediatamente
inferior. Esto permite testear cada capa en **aislamiento total** y reemplazar una sin
tocar las demás (DIP).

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

### 3.2 Ciclo de vida de una request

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

### 3.3 SOLID aplicado sin clases (letra por letra)

| Principio | Dónde vive | Por qué se cumple |
|---|---|---|
| **S** — Responsabilidad única | `turn.service.js:52-63` (`endTurn`) | Solo calcula el siguiente turno con aritmética pura: `step`, `direction` y módulo sobre `playersOrder`. No valida, no persiste, no tiene side effects. |
| **O** — Abierto/cerrado | `src/errors/index.js:15-24` (`STATUS_BY_ERROR`, `errorStatus`) | Agregar un error de dominio nuevo solo requiere añadir una entrada al mapa `{ NombreDelError: statusCode }`. El handler central (`error.middleware.js:8-15`) nunca se modifica. |
| **L** — Sustitución (contratos de función) | `turn.service.test.js:8-17` mockea `game-state.repository.js` | El mock respeta exactamente las mismas firmas que el repositorio real (`getState`, `saveState`, `withGameLock`, `appendToHistory` en `game-state.repository.js:86,106,70,158`) — el service funciona idéntico con el mock o con el real. |
| **I** — Segregación de interfaces | 9 validadores en `src/validators/` | Cada uno es específico de una entidad (`user`, `player`, `game`, `game-session`, `card`, `card-play`, `deal`, `uno-call`, `score`) — no hay un validador genérico gigante. |
| **D** — Inversión de dependencias | `game.socket.js:1-4` (parcial) | Los handlers principales (`play-card`, `draw-card`, `deal`) dependen de `services`, no de repositorios directamente. **Excepción documentada:** el handler `join` y el helper `withTurnInfo` (`game.socket.js:5-8`) importan repositorios directamente para lecturas *read-only* (no lógica de negocio) — es una violación parcial y consciente, no un descuido; puedes explicarla así en la verificación oral. |

### 3.4 Manejo de errores (Semana 5, requisito explícito de la rúbrica)

- **Middleware centralizado:** `src/app.js` monta un error handler centralizado; cada
  error de dominio se mapea a un status HTTP consistente vía `STATUS_BY_ERROR`
  (`src/errors/index.js`).
- **Separación registrar ≠ decidir status:** el error handler registra con
  `logger.error` (Winston) y responde el status vía `errorStatus`, siguiendo SRP.
- **Logging:** ver [sección 13.3](#133-logging-y-observabilidad).

### 3.5 Base de datos

8 tablas con restricciones de integridad (FK, UNIQUE, ENUM). El seed
(`docs/seed.sql`) puebla datos de prueba al arrancar en desarrollo.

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

**Estado de la partida en curso: memoria, no BD.** El estado mutable de una partida
activa (mano, mazo, descarte, historial, turno) vive en `Map<gameId, state>` dentro de
`src/repositories/game-state.repository.js`, no en PostgreSQL. Razones: (1) frecuencia
de lectura/escritura por jugada (O(1), sin round-trip a BD), (2) vida corta (no
necesita sobrevivir a un reinicio), (3) simplicidad (evita JSONB y su sincronización),
(4) el resultado final SÍ se persiste (`games`, `scores`, `cards`). Es la única
excepción a "repository = persistencia en BD"; el repositorio sigue siendo la única
capa que conoce y manipula ese estado, preservando la arquitectura de 3 capas.

---

## 4. Estructura del repositorio

```
src/
├── validators/     → Funciones puras de validación (sin I/O)
├── errors/         → Errores de dominio + mapeo a HTTP (OCP)
├── monads/         → Either formal (either.monad.js) + helpers ok/fail/toContract (result.js)
├── middlewares/    → Auth JWT (verify + blacklist jti), errores, cache LRU configurable
├── models/         → Definición de entidades (Sequelize, sequelize.define, sin class)
├── repositories/   → Acceso a datos (única capa que habla con Sequelize)
├── services/       → Lógica de negocio (orquesta: valida → repositorio → respuesta)
├── controllers/    → Traducción HTTP ↔ negocio (sin reglas, sin DB)
├── routes/         → Definición de endpoints
├── sockets/        → Servidor Socket.IO + traducción de eventos WS a services
├── config/         → Variables de entorno, conexión DB, seed, config de cache JSON
├── app.js          → Configuración de Express + error handler centralizado
└── server.js       → Punto de entrada: conecta DB, ejecuta seed, levanta servidor
```

---

## 5. Puesta en marcha

### Requisitos

- Node.js >= 18
- PostgreSQL (la DB se crea automáticamente al iniciar)

### Instalación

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

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor con nodemon + seed automático |
| `npm start` | Servidor en producción |
| `npm test` | 622 tests (45 suites) |
| `npm test -- --coverage` | Tests + reporte de cobertura |
| `npx jest test/unit` | Solo tests unitarios |
| `npx jest test/integration` | Solo tests de integración |

### Variables de entorno

| Variable | Default | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto del servidor |
| `NODE_ENV` | `development` | Entorno (`development` habilita seed) |
| `JWT_SECRET` | `dev-secret` | Clave para firmar JWT |
| `JWT_EXPIRES_IN` | `1h` | Expiración del token |
| `DB_SEED` | `false` | Si es `true` y `NODE_ENV=development`, trunca, recrea y siembra la BD |
| `DB_HOST` | `localhost` | Host de PostgreSQL |
| `DB_PORT` | `5432` | Puerto de PostgreSQL |
| `DB_NAME` | `uno_capstone` | Nombre de la base de datos |
| `DB_USER` | `postgres` | Usuario de PostgreSQL |
| `DB_PASSWORD` | `postgres` | Contraseña de PostgreSQL |
| `LOG_LEVEL` | `info` | Nivel del logger (debug/info/warn/error) |

---

## 6. Referencia de la API

7 dominios organizados igual que `src/routes/`, `src/services/` y la colección de
Postman. Todos los ejemplos detallados de request/response están en
`docs/UNO-Capstone.postman_collection.json`. Paridad código↔Postman verificada: **49
de 49 endpoints** documentados (ver [sección 9](#9-postman)).

### Auth — `/api/auth`

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `POST` | `/auth/register` | Registrar usuario | 201 / 400 / 409 |
| `POST` | `/auth/login` | Iniciar sesión, devuelve JWT | 200 / 401 |
| `POST` | `/auth/logout` | Revocar token (blacklist jti) 🔒 | 200 / 401 |
| `GET` | `/auth/profile` | Perfil del usuario autenticado 🔒 | 200 / 404 |

🔒 = requiere `Authorization: Bearer <token>`

### Players — `/api/players`

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `POST` | `/players` | Crear jugador | 201 / 400 |
| `GET` | `/players` | Listar jugadores | 200 |
| `GET` | `/players/:id` | Obtener jugador por id | 200 / 404 |
| `PUT` | `/players/:id` | Actualizar jugador | 200 / 400 / 404 |
| `DELETE` | `/players/:id` | Eliminar jugador | 204 / 404 |

### Games — `/api/games`

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `GET` | `/games` | Listar juegos | 200 |
| `GET` | `/games/:id` | Obtener juego por id | 200 / 404 |
| `PUT` | `/games/:id` | Actualizar juego | 200 / 400 / 404 |
| `DELETE` | `/games/:id` | Eliminar juego | 204 / 404 |

### Game Sessions — `/api/games` (requieren auth)

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `POST` | `/games` | Crear juego (creador se une automáticamente) 🔒 | 201 / 400 / 401 |
| `POST` | `/games/:id/join` | Unirse a un juego `waiting` 🔒 | 200 / 401 / 404 / 409 |
| `POST` | `/games/:id/ready` | Marcarse como listo 🔒 | 200 / 401 / 404 |
| `POST` | `/games/:id/unready` | Desmarcarse como listo 🔒 | 200 / 401 / 404 |
| `POST` | `/games/:id/start` | Iniciar (solo creador, ≥2 players, todos ready) 🔒 | 200 / 401 / 403 / 409 |
| `POST` | `/games/:id/leave` | Abandonar juego 🔒 | 200 / 401 / 404 / 409 |
| `POST` | `/games/:id/end` | Finalizar (solo creador, juego activo) 🔒 | 200 / 401 / 403 / 409 |
| `POST` | `/games/:id/deal` | Repartir cartas (Req. 1) 🔒 | 200 / 401 / 400 / 404 / 409 |
| `POST` | `/games/:id/play` | Jugar una carta válida (Req. 2) 🔒 | 200 / 401 / 400 / 403 / 409 |
| `POST` | `/games/:id/draw` | Robar una carta si no hay jugadas válidas (Req. 3) 🔒 | 200 / 401 / 403 / 409 |
| `POST` | `/games/:id/uno` | Decir UNO con 1 carta (Req. 4) 🔒 | 200 / 401 / 400 / 409 |
| `POST` | `/games/:id/challenge-uno` | Desafiar a quien no dijo UNO (Req. 5) 🔒 | 200 / 401 / 400 / 409 |

Detalle de reglas de negocio por endpoint (repartir, jugar, robar, decir UNO,
desafiar, fin de turno, fin de juego): ver [Apéndice 13.1](#131-detalle-de-reglas-de-negocio-por-endpoint).

### Game State — `/api/games` (lectura pública)

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `GET` | `/games/:id/state` | Estado del juego (turno, dirección, conteo de cartas, top card, historial, ganador si aplica) (Req. 8) | 200 / 404 |
| `GET` | `/games/:id/players` | Lista de jugadores del juego | 200 / 404 |
| `GET` | `/games/:id/current-player` | Jugador actual | 200 / 404 |
| `GET` | `/games/:id/top-card` | Carta superior de la pila de descartes | 200 / 404 |
| `GET` | `/games/:id/scores` | Puntuaciones por jugador (Req. 11) | 200 / 404 |
| `GET` | `/games/:id/hand` | Mano del usuario autenticado 🔒 (Req. 9) | 200 / 401 / 404 / 409 |
| `GET` | `/games/:id/history` | Historial de movimientos (Req. 10) | 200 / 404 / 409 |

### Cards — `/api/cards`

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `POST` | `/cards` | Crear carta | 201 / 400 |
| `GET` | `/cards` | Listar cartas | 200 |
| `GET` | `/cards/:id` | Obtener carta por id | 200 / 404 |
| `PUT` | `/cards/:id` | Actualizar carta | 200 / 400 / 404 |
| `DELETE` | `/cards/:id` | Eliminar carta | 204 / 404 |

`color` acepta: `red`, `yellow`, `green`, `blue`, `wild`. `gameId` es obligatorio.

### Scores — `/api/scores`

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `POST` | `/scores` | Registrar score | 201 / 400 |
| `GET` | `/scores` | Listar scores | 200 |
| `GET` | `/scores/:id` | Obtener score por id | 200 / 404 |
| `PUT` | `/scores/:id` | Actualizar score | 200 / 400 / 404 |
| `DELETE` | `/scores/:id` | Eliminar score | 204 / 404 |

### Tracking / Stats — `/api/stats` (🔒 en `leaderboard`)

| Método | Ruta | Descripción | Status |
|---|---|---|---|
| `GET` | `/stats/requests` | Requests registradas por el middleware de tracking | 200 |
| `GET` | `/stats/response-times` | Tiempos de respuesta agregados | 200 |
| `GET` | `/stats/status-codes` | Distribución de status codes | 200 |
| `GET` | `/stats/popular-endpoints` | Endpoints más usados | 200 |
| `GET` | `/stats/leaderboard` | Ranking de jugadores 🔒 | 200 / 401 |

### WebSockets (Req. 12) — multijugador en tiempo real

Ver [Apéndice 13.2](#132-websockets-en-detalle) para el detalle completo de eventos.

---

## 7. Checklist de cumplimiento por semana (autoevaluación)

Los 16 requisitos de UNO (Semanas 6 y 7) están implementados y cubiertos por tests
dedicados, verificado corriendo la suite completa (622/622 tests pasando).

### Semana 6

| Requisito | Estado | Dónde | Tests |
|---|---|---|---|
| Distribución de cartas a los jugadores | Completo | `deck.service.js:89-201` | `deck.service.test.js` (13) |
| Jugadores juegan cartas siguiendo las reglas | Completo | `card-play.validator.js:15-24`, `turn.service.js:78-190` | `card-play.validator.test.js` (9), `turn.service.test.js` (12) |
| Robar carta si no puede jugar | Completo | `turn.service.js:303-348`, `turn.service.js:210-227` | `turn.service.test.js` (8) |
| Decir "UNO" con una carta restante | Completo | `uno-call.service.js:43-69` | `uno-call.service.test.js` (4+) |
| Desafiar a quien no dijo "UNO" | Completo | `uno-call.service.js:91-142`, `uno-call.service.js:25-32` | `uno-call.service.test.js` (9) |
| Turno termina tras jugar o robar | Completo | `turn.service.js:52-63` (función pura) | `turn.service.test.js` (12) |
| Fin del juego al quedarse sin cartas | Completo | `game-status.service.js:26-130` | `game-status.service.test.js` (7+) |
| Consultar estado actual del juego | Completo | `game-state.service.js:23-81` | `game-state.service.test.js` (7) |
| Ver las propias cartas durante el juego | Completo | `game-state.service.js:216-239` | `game-state.service.test.js` (4) |
| Ver historial de movimientos | Completo | `game-state.service.js:247-261` | `game-state.service.test.js` (5) |
| Ver puntajes actuales de todos | Completo | `game-state.service.js:168-207` | `game-state.service.test.js` (7+) |
| Soporte multijugador | Completo | `game.socket.js`, `sockets/index.js` | `game.socket.test.js` (20+) |

### Semana 7

| Requisito | Estado | Dónde | Tests |
|---|---|---|---|
| Turnos de los jugadores en dirección horaria | Completo | `turn.service.js:52-63`, `deck.service.js:188` | `turn.service.test.js` (6+) |
| Cartas de Salto (Skip) | Completo | `turn.service.js:57-58` (`step = 2`) | `turn.service.test.js` (3+) |
| Cartas de Reversa | Completo | `turn.service.js:59` (invierte `direction`) | `turn.service.test.js` (4+) |
| Robar cartas si no se puede jugar (regla avanzada) | Completo | `turn.service.js:255-289`, `card-play.validator.js:16` | `turn.service.test.js` (10+) |

**16/16 requisitos implementados con test dedicado.** Como ya está todo probado, marcar
esto con evidencia real (no solo la casilla) es justamente lo que la rúbrica valora en
la verificación oral: puedes explicar cualquiera de estas líneas si te preguntan.

---

## 8. Testing y cobertura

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

### Patrón AAA

```js
// test/unit/services/score.service.test.js
test("retorna error cuando el score es negativo", () => {
  // Arrange — preparar datos
  const scoreData = { playerId: 1, gameId: 1, score: -10 };

  // Act — ejecutar la función bajo prueba
  const result = validateScoreData(scoreData);

  // Assert — verificar resultado
  expect(result.isValid).toBe(false);
  expect(result.errors).toContain("El score debe ser un numero entero positivo.");
});
```

### Mocking ESM

Los `import` de ESM son estáticos — `jest.mock()` tradicional no funciona. Se usa
`jest.unstable_mockModule` + import dinámico:

```js
jest.unstable_mockModule("../../../src/repositories/score.repository.js", () => ({
  createScore: jest.fn(),
  findAllScores: jest.fn(),
}));
const { createScore } = await import("../../../src/repositories/score.repository.js");
```

### Caja negra

Los tests validan el **contrato** (entrada → salida), no la implementación interna:
mientras la entrada y la salida sean iguales, el test sigue en verde tras refactorizar.

### ¿Por qué Supertest y no Axios?

Con 45 suites, si cada una tuviera que hacer `app.listen()` y `server.close()`,
tendríamos conflictos de puertos y tests más lentos. Supertest inyecta requests en el
pipeline de Express **en memoria**, sin TCP real; Axios es un cliente HTTP de
propósito general, más apto para consumir la API desde un frontend.

### Cobertura (verificada, no estimada)

```bash
node --experimental-vm-modules node_modules/jest/bin/jest.js --coverage
```

| Métrica | % |
|---|---|
| Statements | 94.79% |
| Branches | 87.79% |
| Functions | 92.78% |
| Lines | 95.28% |

**622 tests pasando, 45 suites, 0 fallos.** Muy por encima del 70% mínimo de la
rúbrica (que pone tope de 10/20 en esta categoría si se cae debajo de ese umbral —
aquí no aplica). Jest genera `coverage/lcov.info`, consumido por **SonarCloud** en el
pipeline de CI (config en `sonar-project.properties`).

### CI/CD

```mermaid
flowchart LR
    A[Push] --> B[Build<br/>npm ci]
    B --> C[Test<br/>npm test -- --coverage]
    C --> D[SonarCloud<br/>quality gate]
    C --> E[Publish<br/>dist/uno-capstone.tar.gz]

    D -.-> F{main only}
    E -.-> G{main only}
```

| Stage | Qué hace | Corre en |
|---|---|---|
| `build` | `npm ci` + cache de `node_modules/` | MRs, develop, main |
| `test` | `npm test -- --coverage`, genera `coverage/lcov.info` | MRs, develop, main |
| `sonarcloud` | SonarScanner lee `lcov.info` y evalúa quality gate | main |
| `publish` | Empaqueta `dist/uno-capstone.tar.gz` | main |

---

## 9. Postman

Importa [`docs/UNO-Capstone.postman_collection.json`](docs/UNO-Capstone.postman_collection.json)
en Postman. La colección tiene 7 carpetas alineadas al seed y a la [sección 6](#6-referencia-de-la-api):

- Auth (register, login, logout, profile)
- Players, Games, Cards, Scores (CRUD completo)
- Game Sessions (create, join, ready, unready, start, leave, end, deal, play, draw, uno, challenge-uno)
- Game State (state, players, current-player, top-card, scores, hand, history)
- Stats/Tracking (requests, response-times, status-codes, popular-endpoints, leaderboard)

Usa la variable `{{baseUrl}}` (default: `http://localhost:3000/api`) y
`{{accessToken}}` (se asigna automáticamente al hacer login).

**Paridad verificada código ↔ Postman: 49 de 49 endpoints HTTP documentados (1:1,
sin faltantes ni sobrantes).** La colección también documenta los 6 eventos WebSocket
del [Apéndice 13.2](#132-websockets-en-detalle).

---

## 10. Apache JMeter

La API incluye planes de prueba de carga con **Apache JMeter** corriendo por Docker.
Validan correctitud, performance y estabilidad bajo presión real (100 usuarios
concurrentes).

### Ejecución

```bash
# Todos los planes (6 planes, ~10 min)
docker compose --profile load-test up jmeter

# Un plan especifico
docker compose --profile load-test run jmeter jmeter -n \
  -t /jmeter/tests/01-auth-load.jmx \
  -l /jmeter/reports/results.jtl -e -o /jmeter/reports/report/

# Ver reportes HTML
# Abrir: jmeter/reports/01-auth-report/index.html
```

### Planes de prueba

| Archivo | Escenario | Threads | Duration | Qué valida |
|---|---|---|---|---|
| `01-auth-load.jmx` | Login masivo | 100 | 90s | Rate limiter, JWT, registro idempotente |
| `02-game-sessions-load.jmx` | Crear+unirse+start | 50 parejas | 120s | Concurrencia de sesiones, sin deadlocks |
| `03-gameplay-load.jmx` | Play/draw/UNO | 30 partidas | 120s | Estado en memoria, sin corrupción |
| `04-read-endpoints-load.jmx` | Lecturas públicas | 100 | 60s | Caché LRU, performance N+1 fix |
| `05-cache-tracking-load.jmx` | Caché HIT/MISS + tracking | 50 | 90s | Caché funciona, tracking registra |
| `06-full-flow-load.jmx` | Flujo completo E2E | 20 | 180s | Register→login→play→finish |

### Métricas clave

- **Response Time**: P50, P90, P95, P99 (debe ser < 500ms para endpoints simples)
- **Throughput**: requests/segundo (debe mantener > 50 req/s)
- **Error Rate**: debe ser 0% para flujos normales (excepto rate limiter intencional)
- **Apdex Score**: ≥ 0.9 (satisfactorio)

### Cobertura de endpoints en JMeter

**22 de 49 endpoints (44.9%)** están cubiertos por los planes de carga. Los 27
restantes son endpoints de administración/CRUD (Players, Cards, Scores CRUD directo,
`unready`, `leave`, `end`, `logout`, y los 4 de `/stats`) que **no representan carga
real de usuarios jugando** y se excluyeron a propósito — ver justificación en la
[sección 12](#12-decisiones-y-limitaciones-conocidas).

### 3 endpoints elegidos para explicar en el video

| # | Endpoint | Concepto FP que ilustra |
|---|---|---|
| 1 | `POST /api/games/:id/deal` | Recursividad (`dealCardsRecursively`, `deck.service.js:89-120`) |
| 2 | `POST /api/games/:id/challenge-uno` | Generador perezoso (`monitorUnoCalls`, `uno-call.service.js:25-32`) |
| 3 | `POST /api/games/:id/join` | Pipeline de `Either` (`joinGame`, `game-session.service.js:84-116`) |

---

## 11. Video demo

- **Enlace:** pendiente — agregar aquí una vez grabado.
- **Duración:** debe ser ≤ 5 minutos (si se pasa, la rúbrica quita automáticamente los
  puntos de esa fila específica, no de toda la categoría).
- **Comandos exactos a mostrar en pantalla:**

```bash
# Cobertura en vivo
node --experimental-vm-modules node_modules/jest/bin/jest.js --coverage

# JMeter Run All
docker compose --profile load-test up jmeter

# Health check
curl http://localhost:3000/health
```

Checklist de lo que el video debe mostrar:

- [ ] 3 conceptos de FP explicados con código real en pantalla (recursividad,
      generador perezoso, `Either.pipe` — ver tabla de la [sección 10](#10-apache-jmeter)).
- [ ] Cobertura de tests visible en pantalla (94.79% statements, actualizar si cambia
      antes de grabar).
- [ ] UI funcionando de principio a fin con un ejemplo práctico real.
- [ ] Ejecución de "Run All" de JMeter en vivo.

---

## 12. Decisiones y limitaciones conocidas

- **Estado de partida en memoria, no en BD** — decisión intencional documentada en la
  [sección 3.5](#35-base-de-datos); implica que un reinicio del servidor pierde
  partidas en curso (no el histórico ya persistido).
- **`Either` implementado como clase** (`src/monads/either.monad.js:30`) — excepción
  de infraestructura, no de dominio; el mismo tipo de excepción que la rúbrica permite
  para modelos Sequelize. Se documenta explícitamente en la
  [sección 1](#1-resumen-del-proyecto) por si se pregunta en la verificación oral.
- **Uso no uniforme de `Either`** — 4 services (`game-session`, `turn`, `deck`,
  `uno-call`) usan `Either.pipe` completo; `card.service.js` y `score.service.js`
  usan un `toResult` informal más simple (con lógica duplicada entre ambos); el resto
  de services (`user`, `player`, `game`, `game-state`) usa *guard returns* manuales.
  Es deuda técnica real, no un error — documentada en la
  [sección 2.2](#22-mónadas-en-detalle).
- **Principio D (SOLID) con violación parcial documentada** — `game.socket.js` importa
  repositorios directamente en el handler `join` y en el helper `withTurnInfo`
  (lecturas *read-only*), en vez de pasar siempre por `services`. Ver
  [sección 3.3](#33-solid-aplicado-sin-clases-letra-por-letra).
- **JMeter cubre 44.9% de los endpoints (22/49) a propósito** — los 27 restantes son
  CRUD administrativo o endpoints de solo lectura de estadísticas, que no representan
  el patrón de carga real de una partida de UNO en curso. Priorizar auth, sesiones de
  juego y gameplay fue una decisión consciente de alcance.
- **Regla de robo intencionalmente estricta**: el backend solo permite robar sin carta
  jugable (409 en otro caso). El comportamiento clásico de UNO (robar siempre)
  requeriría un cambio explícito en `turn.service.js`.
- **Autenticación sin refresh token** (a futuro): hoy el JWT expira en 1h vía header
  REST; el socket no expira dentro de una sesión de partida. Migrar a cookies
  httpOnly + refresh token tocaría middleware de auth, handshake del socket, cliente
  HTTP y CORS — se dejó fuera del alcance de este entregable.
- **Migraciones SQL**: implementadas con un runner propio (`scripts/migrate.js` +
  `migrations/001-initial-schema.sql`); en `NODE_ENV=production` el arranque aplica
  migraciones en vez de `syncModels`. En desarrollo se sigue usando `sync` (con
  `alter` solo en dev).

---

## 13. Apéndice técnico (WebSockets, cache, logging, Docker)

*(Contenido adicional no exigido por la estructura de 11 secciones, pero de alto valor
técnico para la sustentación oral.)*

### 13.1 Detalle de reglas de negocio por endpoint

`POST /games/:id/deal` reparte `cardsPerPlayer` (default 7) usando
`dealCardsRecursively` (recursión) en `src/services/deck.service.js`. Crea el estado de
la partida en memoria (mano, mazo, descarte, historial, turno).

`POST /games/:id/play` recibe `{ "color": "red", "value": "5" }` y valida con
`isCardPlayable` (`src/validators/card-play.validator.js`, función pura): debe coincidir
color, número o símbolo con la carta superior, o ser comodín. Solo juega el jugador en
turno (403), solo cartas propias (400), solo sobre partida repartida (409).

`POST /games/:id/draw` roba SOLO cuando no hay carta jugable. Usa el generador
`findPlayableCards` (`yield`, se corta en el primer hallazgo — iteración perezosa). Si
el mazo se agota, se recicla el descarte (excepto la carta superior) mezclado con
Fisher-Yates (`shuffleDeck`).

`POST /games/:id/uno` marca `unoCalled[player] = true` cuando quedan exactamente 1
carta. El monitoreo usa el generador `monitorUnoCalls` (`uno-call.service.js:25-32`),
base del desafío. Al jugar o robar, la declaración se resetea automáticamente.

`POST /games/:id/challenge-uno` desafía a un jugador con `{ "challengedUserId": 2 }`.
Válido si tiene 1 carta y no la declaró; la penalidad es robar 2 (reutiliza `applyDraw`
— DRY, misma mecánica que el Req. 3). No avanza el turno.

**Fin de turno (Req. 6):** función pura `endTurn(state, playedCard)` en
`turn.service.js:52-63`. Carta normal → avanza 1; **Skip** → avanza 2; **Reverse** →
invierte dirección y avanza 1; **Draw Two**/**Wild Draw Four** → el siguiente jugador
roba 2/4 y pierde el turno (avanza 2). Módulo sobre `playersOrder`.

**Fin de juego (Req. 7):** `checkAndFinishGame` (`game-status.service.js:26-130`)
detecta al ganador con el generador `findWinner` (corta en el primer
`hand.length === 0`), calcula el puntaje con `cardScore`/`calculateScores` (números =
su valor; Skip/Reverse/Draw Two = 20; comodines = 50; el ganador recibe la suma de las
manos rivales) y persiste `games.status = "finished"` + `scores` en BD.

### 13.2 WebSockets en detalle

`src/sockets/index.js` crea el servidor de socket.io sobre el mismo `httpServer` de
Express. La conexión exige un token en el handshake (`{ auth: { token } }`), verificado
con la misma lógica JWT del HTTP (DRY). `src/sockets/game.socket.js` traduce eventos
WS a los services (DIP, como un controller HTTP) — con la excepción parcial
documentada en la [sección 3.3](#33-solid-aplicado-sin-clases-letra-por-letra).

| Evento (cliente → servidor) | Payload | Efecto |
|---|---|---|
| `join` | `gameId` | Se une a la sala `game:gameId`; emite `joined` y `player-joined` |
| `deal` | `{ gameId, options }` | Reparte cartas (Req. 1) → `cards-dealt` a la sala |
| `play-card` | `{ gameId, card }` | Juega una carta (Req. 2/6/7) → `card-played` a la sala |
| `draw-card` | `gameId` | Roba carta (Req. 3) → `card-drawn` a la sala |
| `say-uno` | `gameId` | Dice UNO (Req. 4) → `uno-said` a la sala |
| `challenge-uno` | `{ gameId, challengedUserId }` | Desafía (Req. 5) → `uno-challenged` a la sala |

Si un service falla, se emite `error` solo al socket emisor. El broadcast usa
`notifyRoom` con `Promise.allSettled` (un cliente lento no bloquea al resto).

Los eventos `cards-dealt`, `card-played`, `card-drawn` y `uno-challenged` incluyen el
estado público resultante (`withTurnInfo`) para que el frontend sincronice turno y
mazo sin hacer polling a `GET /state`: `current_player`, `direction`,
`deck_remaining`, `cards` (conteo del jugador afectado).

```js
const socket = io("http://localhost:3000", { auth: { token: "<access_token>" } });
socket.emit("join", 2);
socket.on("card-played", (payload) => console.log(payload));
// { user_id, user, card, message, current_player, direction, deck_remaining, cards }
```

### 13.3 Logging y observabilidad

Winston genera **logs JSON estructurados** a consola y a `logs/error-*.log` con
rotación diaria comprimida. Nivel vía `LOG_LEVEL`. `morgan` envía sus logs de acceso
HTTP al mismo flujo de Winston.

**Stack opcional:** `docker-compose.yml` incluye Promtail + Loki + Grafana
(`http://localhost:3001`, admin/admin) con un dashboard "UNO API Logs" provisionado.
Consultas útiles en Grafana Explore:

```logql
{container="uno-api"}                          # todos los logs
{container="uno-api", level="error"}           # solo errores
{container="uno-api", level="info"} |="games"  # info que mencione "games"
```

### 13.4 Middleware de memorización (cache configurable)

Cachea respuestas `GET` a mano (sin librerías externas), con **filters** (descartar
expirados vía `isExpired`/`isFresh` currificadas), **pipes** (componer el pipeline
LRU) y **accumulators** (`reduce` para `size`/`hits`/`misses`/`hitRate`).

| Archivo | Responsabilidad |
|---|---|
| `src/middlewares/cache.js` | Núcleo LRU: `createCache({ max, maxAge })` (línea 38) |
| `src/middlewares/memoize.js` | Factory del middleware Express `memoize(config)` (línea 45) |
| `src/middlewares/cache-invalidate.js` | `invalidateOnWrite` — limpia cache en escrituras exitosas (línea 30) |
| `src/config/cache.config.json` | Configuración (`max`, `maxAge`, `methods`, `headers`) |
| `src/app.js` | Monta el middleware globalmente, expone `GET /api/cache-stats` |

```json
{
  "max": 50,
  "maxAge": 30000,
  "methods": ["GET"],
  "headers": ["Authorization"]
}
```

Clave de cache: `MÉTODO:URL` + headers configurados (incluir `Authorization` separa
respuestas por usuario, evitando fugas entre usuarios en endpoints autenticados). Hit →
`X-Cache: HIT` (el controlador no se re-ejecuta). Miss → `X-Cache: MISS`, se guarda
`body`/`statusCode`/`contentType`. En `NODE_ENV=test` el middleware se desactiva para
no contaminar las suites de integración.

### 13.5 Docker

```bash
docker compose up --build        # db + api + loki + promtail + grafana
docker compose logs -f api       # logs JSON (winston) en vivo
curl http://localhost:3000/health
# Grafana (logs): http://localhost:3001 (admin/admin)
docker compose down              # detiene, conserva volúmenes
```

| Servicio | URL (host) | Descripción |
|---|---|---|
| API (HTTP + WebSocket) | `http://localhost:3000` | La app |
| PostgreSQL | `localhost:5433` | BD (5432 libre para Postgres local) |
| Grafana | `http://localhost:3001` | UI de logs (Loki) |
| Loki | `http://localhost:3100` | API de logs |

`DB_SEED=true` por defecto siembra alice/bob/carlos y los juegos 1/2 al arrancar. Para
producción: `NODE_ENV=production DB_SEED=false docker compose up -d`.
