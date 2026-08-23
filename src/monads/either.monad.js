// MONAD EITHER (Activity 2 - Functors/Monads on the capstone)
// -----------------------------------------------------------
// Either es un Monad que representa computaciones que pueden FALLAR.
// Tiene dos "caras" (tambien llamadas constructores):
//
//   - Right(value): la computacion EXITOSA. Contiene el valor util.
//   - Left(error): la computacion FALLIDA. Contiene la descripcion del error.
//
// Por que es un MONAD y no solo un Functor?
//   - Como Functor, solo ofreceria `map(fn)`: transforma el valor de Right
//     pero NO puede encadenar pasos dependientes que puedan fallar.
//   - Como Monad, ofrece `chain(fn)`: cada paso recibe el valor del paso
//     anterior, puede fallar (devolviendo Left) y si falla, TODOS los
//     pasos siguientes se saltan automaticamente (cortocircuito).
//
// En el capstone se usa para reescribir las guardas de
// src/services/game-session.service.js, eliminando el patron repetitivo:
//
//   if (!game) return { success: false, statusCode: 404, errors: [...] };
//   if (game.status !== "waiting") return { success: false, ... };
//   ...
//
// por una cadena declarativa de `chain` cuyo Left (error) cortocircuita.
// Al final, `fold` convierte el Either de vuelta al contrato que ya
// consume el controller: { success, data, errors, statusCode }.

const TAG_RIGHT = "Right";
const TAG_LEFT = "Left";

export class Either {
  /**
   * @param {"Right"|"Left"} tag - Cara del Either.
   * @param {*} value - Valor si es Right; error si es Left.
   */
  constructor(tag, value) {
    this.tag = tag;
    this.value = value;
  }

  /** Crea un Either exitoso. Alias de right(). */
  static of(value) {
    return new Either(TAG_RIGHT, value);
  }

  /** Crea un Either exitoso (Right). */
  static right(value) {
    return Either.of(value);
  }

  /** Crea un Either fallido (Left). */
  static left(error) {
    return new Either(TAG_LEFT, error);
  }

  /**
   * Ejecuta fn capturando excepciones y rechazos como Left.
   * Util para levantar funciones que pueden lanzar o devolver una Promise
   * que rechaza, sin try/catch manual.
   * @param {() => *|Promise<*>} fn
   * @returns {Either|Promise<Either>}
   */
  static catching(fn) {
    try {
      const result = fn();
      if (result instanceof Promise) {
        return result.then(Either.of, Either.left);
      }
      return Either.of(result);
    } catch (error) {
      return Either.left(error);
    }
  }

  /**
   * Convierte el resultado de un validador { isValid, errors } en un Either.
   * @param {{isValid: boolean, errors: *[]}} validation
   * @param {number} [statusCode=400]
   * @returns {Either}
   */
  static fromValidation(validation, statusCode = 400) {
    return validation.isValid
      ? Either.of(null)
      : Either.left({ statusCode, errors: validation.errors });
  }

  /**
   * Compone una pipeline de pasos monadicos sobre un valor inicial.
   * Cada paso recibe el valor del anterior y debe devolver un Either (o una
   * Promise<Either>). Si algun paso devuelve Left, la pipeline se detiene.
   * @param {Either} start - Valor inicial.
   * @param {...((value: *) => Either|Promise<Either>)} steps
   * @returns {Promise<Either>}
   */
  static async pipe(start, ...steps) {
    let current = start;
    for (const step of steps) {
      current = await current.chain(step);
    }
    return current;
  }

  /** @returns {boolean} true si esta en la cara Right (exito). */
  isRight() {
    return this.tag === TAG_RIGHT;
  }

  /** @returns {boolean} true si esta en la cara Left (fallo). */
  isLeft() {
    return this.tag === TAG_LEFT;
  }

  /**
   * FUNCTOR: aplica fn al valor de Right y devuelve un nuevo Either.
   * Si es Left, lo devuelve sin tocar. Funciona como Array.map.
   * @param {(value: *) => *} fn
   * @returns {Either}
   */
  map(fn) {
    if (this.isLeft()) return this;
    return Either.of(fn(this.value));
  }

  /**
   * MONAD (bind): aplica fn al valor de Right y DEVUELVE el Either que fn
   * produce (aplanando el anidamiento). Si es Left, cortocircuita: no llama
   * a fn y devuelve el Left tal cual.
   * @param {(value: *) => Either|Promise<Either>} fn
   * @returns {Either|Promise<Either>}
   */
  chain(fn) {
    if (this.isLeft()) return this;
    const result = fn(this.value);
    if (result instanceof Either) return result;
    if (result instanceof Promise) {
      return result.then((resolved) =>
        resolved instanceof Either ? resolved : Either.of(resolved)
      );
    }
    return Either.of(result);
  }

  /**
   * Extrae el resultado final: si es Left ejecuta onLeft(error); si es
   * Right ejecuta onRight(value). Normalmente se usa al final de la
   * pipeline para volver al formato que consume el controller.
   * @param {(error: *) => *} onLeft
   * @param {(value: *) => *} onRight
   * @returns {*}
   */
  fold(onLeft, onRight) {
    return this.isLeft() ? onLeft(this.value) : onRight(this.value);
  }

  /**
   * Devuelve el valor de Right, o defaultValue si es Left.
   * @param {*} defaultValue
   * @returns {*}
   */
  getOrElse(defaultValue) {
    return this.isLeft() ? defaultValue : this.value;
  }
}