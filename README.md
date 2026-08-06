# UNO Capstone — Backend Funcional en Node.js

Proyecto final de la materia Programación 4. Consiste en desarrollar el backend de una versión digital del juego de cartas **UNO**, aplicando principios de **programación funcional**: funciones puras, inmutabilidad de datos y mínimos efectos secundarios.

## Objetivo del proyecto

Construir una API REST en Node.js que permita:

- Gestionar jugadores.
- Gestionar partidas (juegos).
- Gestionar las cartas de cada partida.
- Registrar y consultar los scores históricos de los jugadores.

Todo esto respetando una **arquitectura de tres capas** (presentación, lógica de negocio y acceso a datos), usando un **ORM** para la persistencia y priorizando funciones puras siempre que sea posible.


## Arquitectura

```
src/
  config/        -> configuración de entorno y base de datos
  models/        -> definición de entidades (Sequelize)
  repositories/  -> acceso a datos (única capa que habla con Sequelize)
  services/      -> lógica de negocio y validaciones (funciones puras)
  controllers/   -> capa de presentación (traduce HTTP <-> negocio)
  routes/        -> definición de endpoints
  app.js         -> configuración de Express
  server.js      -> punto de entrada, conecta DB y levanta el servidor
test/
  unit/          -> tests de servicios y repositorios con dependencias mockeadas
    services/
    repositories/
  integration/   -> tests de endpoints con Supertest
    controllers/
```

**Flujo de una petición:** `routes -> controller -> service -> repository -> modelo (Sequelize) -> base de datos`

Cada capa solo conoce a la capa inmediatamente inferior, lo que facilita testear, mantener y escalar el proyecto.


## Entidades y endpoints

| Entidad | Endpoint base | Estado |
|---|---|---|
| Players | `/api/players` | Implementado |
| Games | `/api/games` | Implementado |
| Cards | `/api/cards` | Implementado |
| Scores | `/api/scores` | Implementado |
| Auth | `/api/auth` | Implementado |

### Endpoints de Auth

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `POST` | `/api/auth/register` | Registra un nuevo usuario | `201` / `400` / `409` |
| `POST` | `/api/auth/login` | Inicia sesión y devuelve un JWT | `200` / `401` |
| `POST` | `/api/auth/logout` | Revoca el token de acceso (requiere token) | `200` / `401` |
| `GET` | `/api/auth/profile` | Obtiene el perfil del usuario (requiere token) | `200` / `404` / `401` |

La contraseña se guarda hasheada con **bcryptjs** y la sesión usa **JWT** (`jsonwebtoken`).
Al cerrar sesión, el token se agrega a una blacklist (`BlacklistedToken`) para invalidarlo.
Los endpoints `logout` y `profile` requieren el header `Authorization: Bearer <token>`.

Ejemplos:

```json
// POST /api/auth/register
{
  "username": "example_user",
  "email": "example@example.com",
  "password": "password123"
}
```
```json
// 201 Created
{ "message": "User registered successfully" }
```
```json
// POST /api/auth/login
{ "username": "example_user", "password": "password123" }
```
```json
// 200 OK
{ "access_token": "eyJhbGciOiJIUzI1NiIs..." }
```

### Endpoints de Players

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `POST` | `/api/players` | Crea un jugador | `201` / `400` |
| `GET` | `/api/players` | Lista todos los jugadores | `200` |
| `GET` | `/api/players/:id` | Obtiene un jugador por id | `200` / `404` |
| `PUT` | `/api/players/:id` | Actualiza un jugador | `200` / `400` / `404` |
| `DELETE` | `/api/players/:id` | Elimina un jugador | `204` / `404` |

Ejemplo de creación:

```json
// POST /api/players
{
  "name": "Alice",
  "age": 28,
  "email": "alice@example.com"
}
```

```json
// 201 Created
{
  "id": 1,
  "name": "Alice",
  "age": 28,
  "email": "alice@example.com",
  "createdAt": "2026-08-03T10:00:00.000Z",
  "updatedAt": "2026-08-03T10:00:00.000Z"
}
```

### Endpoints de Games

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `GET` | `/api/games` | Lista todos los juegos | `200` |
| `GET` | `/api/games/:id` | Obtiene un juego por id | `200` / `404` |
| `PUT` | `/api/games/:id` | Actualiza un juego | `200` / `400` / `404` |
| `DELETE` | `/api/games/:id` | Elimina un juego | `204` / `404` |

El campo `status` acepta los valores `waiting`, `active` o `finished`. El campo `maxPlayers` debe ser un entero positivo.

### Endpoints de Game Sessions (requieren token)

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `POST` | `/api/games` | Crea un juego como usuario autenticado (lo une como creador) | `201` / `400` / `401` |
| `POST` | `/api/games/:id/join` | Une al usuario a un juego en estado `waiting` | `200` / `400` / `401` / `404` / `409` |
| `POST` | `/api/games/:id/ready` | Marca al usuario como listo | `200` / `401` / `404` |
| `POST` | `/api/games/:id/start` | Inicia el juego (solo el creador, con >= 2 jugadores y todos listos) | `200` / `401` / `403` / `404` / `409` |
| `POST` | `/api/games/:id/leave` | Abandona el juego | `200` / `401` / `404` / `409` |
| `POST` | `/api/games/:id/end` | Finaliza el juego (solo el creador) | `200` / `401` / `403` / `404` / `409` |

Estos endpoints requieren el header `Authorization: Bearer <token>` del login. Al unirse o crear
un juego, se auto-crea un perfil `Player` vinculado al usuario si no existe.

Ejemplo de creación:

```json
// POST /api/games  (Authorization: Bearer <token>)
{
  "title": "UNO",
  "maxPlayers": 4
}
```

```json
// 201 Created
{ "message": "Game created successfully", "game_id": 1 }
```

### Endpoints de Game State (lectura, sin auth)

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `GET` | `/api/games/:id/state` | Estado actual del juego (`waiting`/`active`/`finished`) | `200` / `404` |
| `GET` | `/api/games/:id/players` | Lista de jugadores del juego | `200` / `404` |
| `GET` | `/api/games/:id/current-player` | Jugador actual (el que se unió primero) | `200` / `404` |
| `GET` | `/api/games/:id/top-card` | Carta superior de la pila de descartes | `200` / `404` |
| `GET` | `/api/games/:id/scores` | Puntuaciones de los jugadores agrupadas por username | `200` / `404` |

Ejemplo:

```json
// GET /api/games/2/state
{ "game_id": 2, "state": "active" }
```

```json
// GET /api/games/2/scores
{ "game_id": 2, "scores": { "alice": 120 } }
```

### Endpoints de Cards

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `POST` | `/api/cards` | Crea una carta | `201` / `400` |
| `GET` | `/api/cards` | Lista todas las cartas | `200` |
| `GET` | `/api/cards/:id` | Obtiene una carta por id | `200` / `404` |
| `PUT` | `/api/cards/:id` | Actualiza una carta | `200` / `400` / `404` |
| `DELETE` | `/api/cards/:id` | Elimina una carta | `204` / `404` |

El campo `color` acepta los valores `red`, `yellow`, `green`, `blue` o `wild`. El campo `gameId` es obligatorio (una carta pertenece a un juego).

Ejemplo de creación:

```json
// POST /api/cards
{
  "color": "blue",
  "value": "3",
  "gameId": 1
}
```

```json
// 201 Created
{
  "id": 1,
  "color": "blue",
  "value": "3",
  "gameId": 1,
  "createdAt": "2026-08-03T10:00:00.000Z",
  "updatedAt": "2026-08-03T10:00:00.000Z"
}
```

### Endpoints de Scores

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `POST` | `/api/scores` | Registra un score | `201` / `400` |
| `GET` | `/api/scores` | Lista todos los scores | `200` |
| `GET` | `/api/scores/:id` | Obtiene un score por id | `200` / `404` |
| `PUT` | `/api/scores/:id` | Actualiza un score | `200` / `400` / `404` |
| `DELETE` | `/api/scores/:id` | Elimina un score | `204` / `404` |

El campo `score` debe ser un número entero positivo. Los campos `playerId` y `gameId` son obligatorios (el score pertenece a un jugador en un juego). El registro histórico usa `timestamp` en lugar de `createdAt` y no expone `updatedAt`.

Ejemplo de creación:

```json
// POST /api/scores
{
  "playerId": 1,
  "gameId": 1,
  "score": 200
}
```

```json
// 201 Created
{
  "id": 1,
  "playerId": 1,
  "gameId": 1,
  "score": 200,
  "timestamp": "2026-08-03T10:00:00.000Z"
}
```


## Tests

Los tests están organizados en la carpeta `test/` separando **unitarios** (con dependencias externas mockeadas) de **integración** (endpoints reales vía Supertest). Se usa el patrón **AAA** (Arrange, Act, Assert).

```bash
# Ejecutar toda la suite
npm test

# Ejecutar solo unitarios
npx jest test/unit

# Ejecutar solo integración
npx jest test/integration
```


## Requisitos

- Node.js 18+
- Base de datos PostgreSQL

## Instalación y ejecución

```bash
# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env

# Levantar el servidor en modo desarrollo
npm run dev
```

El servidor corre por defecto en `http://localhost:3000`. Puedes verificar que está activo con:

```
GET http://localhost:3000/health
```
