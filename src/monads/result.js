// Helpers del Monad Either reutilizables por cualquier service.
// Centralizan el "idioma" que ya uso game-session.service.js:
//
//   ok(value)                -> Right(value)  (exito)
//   fail(statusCode, errors) -> Left({ statusCode, errors })  (fallo)
//   toContract(either)       -> fold que convierte el Either al contrato
//                               { success, data, errors, statusCode } que
//                               consume el controller.
//
// Al vivir aqui (y no duplicados en cada service) se cumple DRY: cuando se
// quiera cambiar el formato del contrato HTTP se cambia en UN solo lugar.
import { Either } from "./either.monad.js";

/** Construye un Either exitoso (Right). */
export const ok = (value) => Either.of(value);

/** Construye un Either fallido (Left) con el status HTTP y los errores. */
export const fail = (statusCode, errors) => Either.left({ statusCode, errors });

/**
 * Consume el Either final de una pipeline y lo devuelve al contrato que
 * ya entiende el controller: { success, data } o { success, statusCode, errors }.
 */
export const toContract = (either) =>
  either.fold(
    (failure) => ({ success: false, statusCode: failure.statusCode, errors: failure.errors }),
    (data) => ({ success: true, data })
  );
