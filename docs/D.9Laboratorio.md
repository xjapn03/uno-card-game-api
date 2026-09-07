# D.9 Laboratorio - Actividad #1: Pruebas End-to-End

## D.9 Laboratorio - Actividad #1: Pruebas End-to-End

**Estado:** Implementado en la rama `feature/e2e-tests` (pendiente de integracion via Merge Request a `develop`).

Se ha implementado una suite completa de pruebas end-to-end (E2E) para el backend del proyecto Capstone UNO, cumpliendo con la rubrica del laboratorio de Programacion IV. La suite utiliza `fetch` nativo (Node 18+) y Jest para simular las interacciones reales de un usuario contra la API REST, verificando que los flujos de trabajo principales funcionan correctamente de principio a fin.

---

## 1. Casos de Uso Identificados y Endpoints Cubiertos

Se identificaron 5 flujos de trabajo principales, cubriendo un total de 31 casos de prueba distribuidos en 5 archivos:

### Flujo 1: Autenticacion de Usuario (6 tests)
Archivo: `test/e2e/auth.e2e.test.js`

| Endpoint | Metodo | Codigos esperados |
|---|---|---|
| `/api/auth/register` | POST | 201 (exito), 400 (validacion), 409 (duplicado) |
| `/api/auth/login` | POST | 200 (exito), 400 (validacion), 401 (credenciales invalidas) |
| `/api/auth/profile` | GET | 200 (autenticado), 401 (sin token) |
| `/api/auth/logout` | POST | 200 (exito) |
| `/api/games` | POST | 401 (sin token o token invalido) |

Escenarios:
- Ciclo completo: registro, login, perfil, logout, reuso de token revocado (401)
- Rechazo de registro duplicado (409)
- Validacion de formulario de registro (400 con todos los errores)
- Credenciales invalidas: mismo mensaje para usuario inexistente y contrasena incorrecta (401 generico)
- Validacion de login incompleto (401, el controller mapea todo error de login a 401)
- Proteccion de endpoints: 401 sin token y 401 con token inventado

### Flujo 2: Gestion de Sesiones de Juego (8 tests)
Archivo: `test/e2e/sessions.e2e.test.js`

| Endpoint | Metodo | Codigos esperados |
|---|---|---|
| `/api/games` | POST | 201 (creacion), 400 (validacion), 401 (sin auth) |
| `/api/games/:id/join` | POST | 200 (unido), 404 (no existe), 409 (lleno) |
| `/api/games/:id/ready` | POST | 200 (listo) |
| `/api/games/:id/unready` | POST | 200 (no listo) |
| `/api/games/:id/start` | POST | 200 (iniciado), 403 (no creador) |
| `/api/games/:id/deal` | POST | 200 (repartido) |
| `/api/games/:id/leave` | POST | 200 (abandono) |
| `/api/games/:id/end` | POST | 200 (finalizado) |
| `/api/games/:id/players` | GET | 200 (lista de jugadores) |

Escenarios:
- Ciclo completo: crear sala, unirse, listo, iniciar, repartir, abandonar
- Finalizacion de partida activa por el creador (endGame)
- Solo el creador puede iniciar la partida (403)
- Validacion de titulo faltante (400)
- Proteccion contra falta de token (401)
- Union a sala inexistente (404)
- Union a sala llena (409)
- Alternar ready/unready (H35)

### Flujo 3: Acciones de Turno (6 tests)
Archivo: `test/e2e/gameplay.e2e.test.js`

| Endpoint | Metodo | Codigos esperados |
|---|---|---|
| `/api/games/:id/play` | POST | 200 (jugada valida), 400 (carta invalida o comodin sin color) |
| `/api/games/:id/draw` | POST | 200 (robo exitoso), 409 (robo con carta jugable) |
| `/api/games/:id/uno` | POST | 200 (declaracion exitosa), 400 (no se puede declarar) |

Escenarios:
- Jugar una carta valida (200) y verificar que el estado cambia
- Jugar carta invalida (color distinto): 400 Bad Request
- Jugar comodin wild sin chosenColor: 400 Bad Request
- Robar solo cuando no hay carta jugable: 200 + carta recibida
- No se puede robar si hay carta jugable: 409 Conflict
- Declarar UNO al quedar con 1 carta: 200

### Flujo 4: Desafio UNO y Penalidades (6 tests)
Archivo: `test/e2e/challenge.e2e.test.js`

| Endpoint | Metodo | Codigos esperados |
|---|---|---|
| `/api/games/:id/challenge-uno` | POST | 200 (desafio exitoso), 400 (ya declaro UNO) |
| `/api/games/:id/play` (accion) | POST | 200 (skip, reverse, draw2, wild4) |

Escenarios:
- Desafiar a quien NO declaro UNO: penalidad de 2 cartas (200)
- Desafiar a quien SI declaro UNO: 400 Bad Request
- Efecto draw2: el siguiente jugador recibe 2 cartas y pierde su turno
- Efecto wild4: el siguiente jugador recibe 4 cartas y pierde su turno
- Efecto skip: el turno salta al siguiente jugador
- Efecto reverse: la direccion del turno se invierte

### Flujo 5: Estado, Scores y Fin de Partida (5 tests)
Archivo: `test/e2e/endgame-scores.e2e.test.js`

| Endpoint | Metodo | Codigos esperados |
|---|---|---|
| `/api/games/:id/state` | GET | 200 (datos del estado) |
| `/api/games/:id/players` | GET | 200 |
| `/api/games/:id/current-player` | GET | 200 |
| `/api/games/:id/top-card` | GET | 200 |
| `/api/games/:id/scores` | GET | 200 |
| `/api/games/:id/history` | GET | 200 |
| `/api/games/:id/hand` | GET | 200 (autenticado), 401 (sin token) |
| `/api/stats/leaderboard` | GET | 200 (autenticado) |
| `/api/scores` | GET | 200 (autenticado) |

Escenarios:
- Consultas de estado devuelven 200 y datos coherentes (current_player, direction, players, top_card, deck_remaining)
- Mano privada requiere autenticacion: 401 sin token
- Mano privada con token propio devuelve cartas del jugador
- Partida completa hasta el final: alguien gana, el score se persiste, el leaderboard responde
- Partida finalizada por el creador (endGame) no produce ganador ni score

---

## 2. Arquitectura de la Suite de Pruebas

### 2.1 Infraestructura

```
test/e2e/
├── config.cjs              # Configuracion centralizada (DRY)
├── jest.config.cjs          # Config de Jest (rootDir = raiz del repo)
├── globalSetup.cjs          # Levanta servidor real (spawn) o reusa existente
├── globalTeardown.cjs       # Mata servidor + limpia BD por prefijo e2e_
├── helpers.js               # Helpers ESM: transporte, oraculo UNO, orquestadores
├── auth.e2e.test.js         # Flujo 1
├── sessions.e2e.test.js     # Flujo 2
├── gameplay.e2e.test.js     # Flujo 3
├── challenge.e2e.test.js    # Flujo 4
├── endgame-scores.e2e.test.js # Flujo 5
```

### 2.2 Mecanismo de Ejecucion

La suite utiliza `globalSetup` y `globalTeardown` de Jest para manejar el ciclo de vida del servidor:

- **globalSetup**: Intenta conectar a un servidor existente (`E2E_REUSE=auto`). Si no responde, lanza `src/server.js` como proceso hijo en el puerto 3200 (evita chocar con 3000 de desarrollo). Espera hasta 60s a que `/health` responda 200.
- **globalTeardown**: Mata el servidor hijo (SIGTERM + SIGKILL si es necesario) y limpia la base de datos borrando todos los usuarios con prefijo `e2e_` y sus partidas asociadas, en orden seguro de FK.

El script `scripts/e2e-run.sh` proporciona una alternativa que maneja el ciclo de vida externamente, util cuando Jest no puede resolver los paths de globalSetup/globalTeardown.

### 2.3 Helpers y Oraculo Independiente

`helpers.js` contiene:
- **Transporte HTTP**: `apiFetch` con `fetch` nativo, parseo JSON, manejo de errores
- **Ciclo de vida de usuarios**: `createAuthenticatedUser`, `registerUser`, `loginUser`, `logoutUser`
- **Acciones de sala**: `createGame`, `joinGame`, `readyUp`, `unreadyUp`, `startGame`, `dealCards`, `leaveGame`, `endGame`
- **Acciones de turno**: `playCard`, `drawCard`, `sayUno`, `challengeUno`
- **Consultas**: `getState`, `getPlayers`, `getCurrentPlayer`, `getTopCard`, `getScores`, `getHistory`, `getHand`, `getLeaderboard`, `getAllScores`
- **Oraculo de reglas UNO**: `isPlayable`, `firstPlayable`, `chooseColor`, `cardPoints`, `nextTurn` (implementacion INDEPENDIENTE del servidor)
- **Mazo determinista**: `deckFrom`, `buildDealDeck`, `padDeck` para escenarios reproducibles
- **Orquestadores**: `setupGame`, `readState`, `readHand`, `playCurrentTurn`, `playUntilGameOver`

El oraculo de reglas UNO es una decision de diseno critica: implementa las reglas de forma independiente al codigo del servidor, de modo que un bug de logica en el backend no se oculte al usar la misma logica del servidor para decidir las jugadas.

---

## 3. Resultados de Ejecucion

### 3.1 Comando de ejecucion

```bash
DB_PORT=5433 npm run test:e2e
```

### 3.2 Salida completa

```
PASS test/e2e/auth.e2e.test.js (6 tests)
PASS test/e2e/sessions.e2e.test.js (8 tests)
PASS test/e2e/gameplay.e2e.test.js (6 tests)
PASS test/e2e/challenge.e2e.test.js (6 tests)
PASS test/e2e/endgame-scores.e2e.test.js (5 tests)

Test Suites: 5 passed, 5 total
Tests:       31 passed, 31 total
Time:        13.739 s
```

### 3.3 Verificacion de la suite unitaria existente

```bash
DB_PORT=5433 npm test

Test Suites: 45 passed, 45 total
Tests:       622 passed, 622 total
```

La suite E2E no afecta los tests existentes: 622 tests unitarios y de integracion siguen pasando correctamente.

---

## 4. Problemas Encontrados y Soluciones

### 4.1 Compatibilidad de Jest 30 con ESM

**Problema:** La configuracion inicial con `jest.e2e.config.json` usaba `<rootDir>` como `test/e2e/`. Esto impedia que Jest 30 resolviera sus propios modulos internos (testRunner, testEnvironment) porque el rootDir no era la raiz del proyecto.

**Solucion:** Se reemplazo el archivo JSON por un `jest.config.cjs` que calcula el rootDir como `path.resolve(__dirname, '..', '..')` (la raiz del repositorio). Los paths de tests y globalSetup/Teardown usan rutas absolutas con `<rootDir>` como prefijo.

### 4.2 Native Binding faltante en Linux

**Problema:** El `node_modules` fue instalado originalmente en Windows, por lo que faltaba el binding nativo de `unrs-resolver` para Linux (`@unrs/resolver-binding-linux-x64-gnu`). Sin este binding, `jest-resolve` retornaba `null` en todas las busquedas de modulos, causando errores de "Module not found" para cualquier archivo configurado en `globalSetup`, `setupFiles`, `testRunner`, etc.

**Solucion:** Se instalo el binding faltante con `npm install @unrs/resolver-binding-linux-x64-gnu`.

### 4.3 Conversiones entre ESM y CommonJS para globalSetup/Teardown

**Problema:** Jest 30 requiere que `globalSetup` y `globalTeardown` se carguen con `require()` (CommonJS), pero el proyecto usa `"type": "module"` en `package.json`, lo que hace que todos los `.js` se traten como ESM.

**Solucion:** Se renombraron los archivos a `.cjs` (CommonJS) y se reescribieron usando `require()`/`module.exports` en lugar de `import`/`export`.

### 4.4 Limpieza de Base de Datos

**Problema:** Las pruebas crean usuarios reales en PostgreSQL. Sin limpieza, cada corrida dejaria basura que contaminaria el leaderboard (LIMIT 10) y romperia la unicidad de usernames.

**Solucion:** El `globalTeardown` se conecta directamente a la BD (solo para limpiar) y borra todos los registros cuyo username comience con `e2e_` (prefijo configurable). El borrado sigue el orden correcto de FK: scores -> cards -> game_players -> games -> players -> api_tracking -> users -> blacklisted_tokens.

### 4.5 Mazo Determinista vs Aleatorio

**Problema:** Los tests de juego necesitan escenarios especificos (p. ej., que el primer jugador tenga una carta roja jugable). Con un mazo aleatorio, el test no seria deterministico.

**Solucion:** El endpoint `POST /api/games/:id/deal` acepta un mazo en el body (DIP). La suite construye el mazo exacto con `buildDealDeck` y lo inyecta, garantizando que cada escenario se reproduce de forma identica en cada ejecucion.

---

## 5. Mapeo a la Rubrica

### 5.1 Completitud de los casos de prueba (30%)

- 5 flujos de trabajo principales identificados y completamente probados
- 31 tests individuales que cubren caminos felices, validaciones, errores 4xx y efectos secundarios
- Cada flujo incluye asserts de codigo de estado, forma del cuerpo de respuesta y efectos secundarios (persistencia en BD, cambios de estado)

### 5.2 Correccion y eficiencia del codigo de prueba (40%)

- Uso de `fetch` nativo de Node 18+ (sin dependencias externas como axios/got)
- Cero mocks y cero imports del codigo del servidor: la suite observa el sistema desde afuera
- `maxWorkers: 1` para evitar condiciones de carrera entre tests que comparten el mismo servidor
- `testTimeout: 120000` para dar margen al servidor bajo prueba
- Usuarios con prefijo `e2e_` y sufijo unico por corrida: las corridas repetidas no colisionan
- `globalTeardown` resiliente: si falla la limpieza, no enmascara los resultados de los tests
- Oracion UNO independiente: `isPlayable`, `firstPlayable`, `nextTurn` implementados desde cero, no copiados del servidor

### 5.3 Calidad y documentacion (30%)

- Cada archivo de test tiene comentarios de cabecera que explican el escenario de negocio, los endpoints cubiertos y los efectos secundarios verificados
- Cada test individual sigue el patron AAA (Arrange-Act-Assert) con comentarios que marcan cada seccion
- `helpers.js` tiene documentacion JSDoc en cada funcion exportada, explicando parametros, comportamiento y decisiones de diseno
- Este documento (`D.9Laboratorio.md`) detalla los casos de uso, la arquitectura, los resultados, los problemas encontrados y las soluciones implementadas

---

## 6. Ejecucion Local

```bash
# Requisitos: PostgreSQL corriendo, Node 18+

# 1. Clonar e instalar
cd UNO-capstone
npm install

# 2. Configurar .env (o usar defaults)
cp .env.example .env
# Editar DB_PASSWORD si es necesario

# 3. Asegurar que PostgreSQL este accesible (local o via Docker)
#    Para usar el PostgreSQL del docker-compose (puerto 5433):
podman start uno-postgres

# 4. Ejecutar la suite E2E
DB_PORT=5433 npm run test:e2e

# 5. Opcional: ejecutar usando el wrapper script
DB_PORT=5433 ./scripts/e2e-run.sh
```
