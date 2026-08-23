import * as R from "ramda";

// Funcion pura: valida los datos de una carta sin tocar nada externo.
//
// EJEMPLO de uso de Ramda en un validador:
// R.allPass combina predicados y R.when aplica un efecto solo si el predicado
// falla. Esto hace la validacion declarativa (que se valida) en vez de
// imperativa (como se valida). Se deja SOLO este validador con Ramda como
// ejemplo didactico: para el resto, los `if` son mas legibles para quien no
// conoce Ramda y mantienen los mensajes de error claros.

const VALID_COLORS = new Set(["red", "yellow", "green", "blue", "wild"]);

// Predicados individuales (reutilizables y componibles).
const isColorValid = (data) =>
  typeof data.color === "string" && VALID_COLORS.has(data.color);

const isValuePresent = (data) =>
  typeof data.value === "string" && data.value.trim() !== "";

const isGameIdPresent = (data) => data.gameId !== undefined && data.gameId !== null;

// R.allPass retorna true solo si TODOS los predicados se cumplen.
const isValidCard = R.allPass([isColorValid, isValuePresent, isGameIdPresent]);

// Registro de errores por regla incumplida, en orden determinista.
const COLOR_ERROR = "El color debe ser red, yellow, green, blue o wild.";
const VALUE_ERROR = "El valor de la carta es obligatorio.";
const GAME_ID_ERROR = "La carta debe pertenecer a un juego (gameId es obligatorio).";

export const validateCardData = (data) => {
  if (isValidCard(data)) {
    return { isValid: true, errors: [] };
  }

  const errors = [];
  R.when(R.complement(isColorValid), () => errors.push(COLOR_ERROR), data);
  R.when(R.complement(isValuePresent), () => errors.push(VALUE_ERROR), data);
  R.when(R.complement(isGameIdPresent), () => errors.push(GAME_ID_ERROR), data);

  return { isValid: errors.length === 0, errors };
};
