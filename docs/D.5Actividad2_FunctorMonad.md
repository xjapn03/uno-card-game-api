# Actividad 2 — Aplicando Functors/Monads al Capstone (UNO)

> Documento de evidencia de la Actividad 2 del Laboratorio 5 de Programming 4:
> aplicación de programación funcional (Monad `Either`) a un caso de uso real
> del capstone UNO. Todos los valores fueron obtenidos ejecutando el proyecto
> y sus pruebas, no estimados.

---

## 1. Caso de uso identificado

El capstone UNO usa en sus servicios un **contrato de resultado**:

```js
// Exito
{ success: true, data: { ... } }

// Falla
{ success: false, statusCode: 404, errors: ["Juego no encontrado."] }
```

El flujo más representativo es **unirse a un juego** (`joinGame` en
`src/services/game-session.service.js`): encadena varias operaciones
**dependientes** donde cada una puede fallar y, si falla, **no debe continuar**:

1. ¿Existe el juego? → si no, 404.
2. ¿Está en estado `waiting`? → si no, 409.
3. ¿Hay cupo? → si no, 409.
4. ¿El usuario ya está dentro? → si está, 409.
5. Recién entonces: crear player si hace falta y agregar al juego.

Con `if` encadenados, cada operación duplicaba el patrón:

```js
if (!game) {
  return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
}
if (game.status !== "waiting") {
  return { success: false, statusCode: 409, errors: [...] };
}
...
```

**Por qué este caso:** es una cadena de transformaciones/operaciones que
comparten el mismo contexto de fallo. Es exactamente el tipo de problema que
un Monad resuelve: **composición secuencial con cortocircuito ante el primer
error**.

---

## 2. Functor o Monad: decisión y justificación

### Opción Functor (`map`)

Un Functor ofrece `map(fn)`: transforma el valor dentro de un contexto.
Sirve cuando solo hay que **transformar** (p. ej. `Array.map`, `Promise.then`).
Pero `map` **no puede**:

- Devolver otro contexto desde la transformación y aplanarlo.
- **Cortocircuitar** una cadena cuando un paso falla.

En nuestro caso cada paso es dependiente del anterior y puede fallar, así que
`map` no es suficiente: encadenar varios `map` sobre `Right/Left` no detiene la
ejecución en el primer error.

### Opción Monad (`chain` / `bind`)

Un Monad agrega `chain(fn)`: la función recibe el valor del paso anterior y
**debe devolver un nuevo contexto** (`Either`), que se aplana. Si algún paso
devuelve `Left`, el resto **no se ejecuta** (cortocircuito).

**Se eligió el Monad `Either`** porque el caso requiere:
1. Composición de pasos dependientes (cada paso usa el valor del anterior).
2. Manejo del error como **valor** (`Left`) en lugar de excepción.
3. Cortocircuito automático (parar en el primer `Left`).

`Either` además encaja con el contrato existente: `Right(data)` = `{ success,
true, data }` y `Left({ statusCode, errors })` = `{ success: false, ... }`.

---

## 3. Implementación

### 3.1 El Monad: `src/monads/either.monad.js`

Nuevo archivo que define la clase `Either` con dos caras:

- `Either.of(value)` / `Either.right(value)` → **Right** (éxito).
- `Either.left(error)` → **Left** (fallo).

API principal (mínima y reutilizable):

| Método | Rol | Descripción |
|--------|-----|-------------|
| `map(fn)` | Functor | Transforma el valor de `Right` (deja `Left` intacto). |
| `chain(fn)` | Monad | Aplica `fn` (sync o async) y aplana el `Either` resultante; cortocircuita en `Left`. |
| `fold(onLeft, onRight)` | Consumidor | Extrae el resultado ejecutando la rama correspondiente. |
| `Either.pipe(start, ...steps)` | Composición | Encadena pasos de `chain` sobre un valor inicial; se detiene en el primer `Left`. |
| `Either.catching(fn)` | Lifting | Convierte excepciones/rechazos en `Left` (sin `try/catch` manual). |
| `Either.fromValidation(result, statusCode)` | Integración | Convierte `{ isValid, errors }` (formato de `src/validators/`) en `Either`. |
| `getOrElse(default)` | Consumidor | Devuelve el valor o un default si es `Left`. |

### 3.2 Integración: `src/services/game-session.service.js`

Se reescribieron las 6 funciones (`createGameForUser`, `joinGame`,
`setPlayerReady`, `startGame`, `leaveGame`, `endGame`) como **pipeline de
`Either.pipe`**. Ejemplo real de `joinGame` (código reducido):

```js
const result = await Either.pipe(
  ok(gameId),                                    // Right(gameId)
  findGameOrFail,                                // paso 1: 404 si no existe
  async (game) =>
    game.status === "waiting"
      ? ok(game)
      : fail(409, ["El juego no acepta nuevos jugadores."]), // paso 2
  async (game) => {                              // paso 3: cupo
    const playersInGame = await countPlayersInGame(gameId);
    return playersInGame < game.maxPlayers
      ? ok(game)
      : fail(409, ["El juego esta lleno."]);
  },
  async (game) => {                              // paso 4: ya dentro?
    const participation = await findParticipation(user.userId, gameId);
    return participation
      ? fail(409, ["El usuario ya esta en el juego."])
      : ok(game);
  },
  async () => {                                  // paso 5: efecto final
    await ensurePlayerForUser(user);
    await addPlayerToGame(gameId, user.userId);
    return ok({ message: "User joined the game successfully" });
  }
);

return toContract(result); // fold(Either -> { success, data, errors, statusCode })
```

Si cualquiera de los pasos devuelve `Left`, la pipeline **no ejecuta los
pasos siguientes** y `toContract` devuelve la misma forma de respuesta que
antes. El contrato público no cambió: **los tests existentes siguen pasando
sin modificaciones** (ver §5).

---

## 4. Antes vs. después

**Antes** (`joinGame` con guardas imperativas):

```js
const game = await findGameById(gameId);
if (!game) return { success: false, statusCode: 404, errors: ["Juego no encontrado."] };
if (game.status !== "waiting") return { success: false, statusCode: 409, errors: [...] };
const playersInGame = await countPlayersInGame(gameId);
if (playersInGame >= game.maxPlayers) return { success: false, statusCode: 409, errors: [...] };
const participation = await findParticipation(user.userId, gameId);
if (participation) return { success: false, statusCode: 409, errors: [...] };
await ensurePlayerForUser(user);
await addPlayerToGame(gameId, user.userId);
return { success: true, data: { message: "User joined the game successfully" } };
```

**Después** (`joinGame` con el Monad):

```js
const result = await Either.pipe(ok(gameId), findGameOrFail, /* ...pasos declarativos... */);
return toContract(result);
```

Beneficios observados:
- **Menos código y menos anidamiento**: cada guarda es un paso declarativo, no un `if` más.
- **Cortocircuito automático**: el primer `Left` detiene la cadena; no hay que recordar retornar en cada `if`.
- **Manejo de errores como valores**: `Left` es un valor, no una excepción; es fácil de testear y componer.
- **Integración con validadores**: `Either.fromValidation` reutiliza `{ isValid, errors }` sin cambios.
- **Comportamiento idéntico**: el contrato con el controller no cambió.

---

## 5. Pruebas y verificación

### Nuevas pruebas: `test/unit/monads/either.monad.test.js`

Cubren las **leyes** del Functor y del Monad y el comportamiento real:

| Grupo | Qué verifica |
|-------|--------------|
| Construcción | `right/of/left` y `isRight/isLeft`. |
| Leyes de Functor | Identidad y composición. |
| Leyes de Monad | Identidad izquierda, identidad derecha, asociatividad. |
| Cortocircuito | `chain`/`pipe` no ejecutan pasos siguientes tras un `Left`. |
| Async | `chain` con `Promise<Either>`, `pipe` con pasos async. |
| `catching` | Captura excepciones y rechazos como `Left`. |
| `fromValidation` | Convierte validadores al Monad. |
| `fold` / `getOrElse` | Extracción correcta de ambas ramas. |

### Regresión: suite existente

Los 505 líneas de `test/unit/services/game-session.service.test.js` **no se
modificaron** y pasan completos, probando que el refactor no alteró el
comportamiento.

### Resultado (ejecución real)

```
npm test
Test Suites: 22 passed, 22 total
Tests:       315 passed, 315 total
```

---

## 6. Reflexión sobre el impacto

El Monad `Either` no reemplaza toda la lógica del proyecto: se aplicó donde
aporta más valor (las cadenas de guardas de `game-session`). Aporta:

1. **Declaratividad**: el flujo se lee de arriba a abajo como una pipeline,
   sin seguimiento mental de `return` tempranos.
2. **Composabilidad**: cualquier paso nuevo se agrega como un elemento más de
   la pipeline; cualquier falla nueva es un `fail(status, errors)` más.
3. **Seguridad**: el cortocircuito garantiza que jamás se ejecuta un efecto
   (ej. `addPlayerToGame`) si una precondición falló.
4. **Mantenibilidad**: menos repetición de la forma `{ success: false, ... }`,
   y el error vive en un solo lugar (`Left`).

**Limitación conocida:** `Either.pipe` requiere `await` al consumir; para
pipeline de solo transformaciones síncronas un Functor (`map`) seguiría siendo
la opción más simple. La elección depende del caso de uso (transformar vs.
componer con fallo).

---

## Referencias de archivos

- `src/monads/either.monad.js` — definición del Monad `Either`.
- `src/services/game-session.service.js` — integración en la lógica de negocio.
- `test/unit/monads/either.monad.test.js` — pruebas del Monad (leyes y uso).
- `test/unit/services/game-session.service.test.js` — regresión (sin cambios).