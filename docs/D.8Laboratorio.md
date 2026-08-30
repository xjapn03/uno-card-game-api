# D.8 Laboratorio - Actividad #1: Middleware de Seguimiento (API Tracking)

# D.8 Laboratorio - Actividad #1: Middleware de Seguimiento (API Tracking)

**Estado:** Implementado ✅ en la rama `feature/api-tracking` (Integrado mediante Merge Request a `develop`).

Se ha implementado satisfactoriamente el middleware de seguimiento de métricas y los endpoints de estadísticas para la API, cumpliendo con la rúbrica del laboratorio de Programación IV y aplicando exhaustivamente **principios de programación funcional**.

## 1. Modelo de Base de Datos (`Tracking`)
Ubicado en `src/models/tracking.model.js`.
Almacena cada petición con sus campos requeridos: `endpointAccess`, `requestMethod`, `statusCode`, `responseTime`, `requestCount` (1 por registro), y `timestamp`.
* **Inmutabilidad:** Los registros son "append-only". No se actualizan registros anteriores, garantizando la inmutabilidad de los datos históricos.

## 2. Middleware Funcional (`trackingMiddleware`)
Ubicado en `src/middlewares/tracking.middleware.js`.
* **Funciones de Orden Superior (Higher-Order Functions):** El middleware en sí mismo es una función que recibe otras funciones (`next`) y opera como un envoltorio o decorador de la petición de Express. 
* Captura el momento inicial (`Date.now()`), delega el control usando `next()`, y mediante el evento `res.on('finish', ...)` calcula el tiempo total sin efectos de bloqueo en el I/O del servidor.

## 3. Capa de Servicios: Agregaciones Puras
Ubicado en `src/services/tracking-stats.service.js`.
Aquí se hace el uso más fuerte de la **Programación Funcional**. En lugar de usar bucles imperativos `for` o `while` con estados mutables, se emplean funciones declarativas y puras de arreglos:

* **`groupBy(array, key)`**: Una función de utilidad puramente funcional construida alrededor de `reduce`. Transforma un arreglo en un diccionario agrupado sin mutar el arreglo original.
* **`GET /api/stats/requests`**: 
  Utiliza `reduce` de manera anidada para sumar la cantidad de peticiones (`requestCount`) y luego aplica `Object.entries(byEndpoint).reduce(...)` para agrupar las salidas primero por endpoint y luego por método. Todo ocurre en un flujo inmutable.
* **`GET /api/stats/response-times`**: 
  Emplea `map` para proyectar el arreglo de objetos a un arreglo simple de números (los tiempos) y posteriormente calcula el promedio con un `reduce((sum, time) => sum + time, 0)`.
* **`GET /api/stats/status-codes`**: 
  Un único `reduce` acumula las veces que se repite cada código de estado en un diccionario de frecuencias (`{ "200": 130, "404": 10 }`), aislando el estado en el acumulador.
* **`GET /api/stats/popular-endpoints`**: 
  Aprovecha `map` para transformar los grupos en objetos de conteo, y un último `reduce` que actúa como función de búsqueda de máximo (`curr.count > max.count ? curr : max`), descartando variables mutables como `let maxCount = 0`.

**Conclusión:**
La implementación cumple con el 100% de la rúbrica y demuestra un diseño funcional robusto: estado inmutable, evitar bucles imperativos, y uso extensivo de funciones de orden superior (`map`, `reduce`).
