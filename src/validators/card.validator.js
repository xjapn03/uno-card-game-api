// Funcion pura: valida los datos de una carta sin tocar nada externo.

const VALID_COLORS = ["red", "yellow", "green", "blue", "wild"];

export const validateCardData = (data) => {
  const errors = [];

  if (!data.color || typeof data.color !== "string" || !VALID_COLORS.includes(data.color)) {
    errors.push("El color debe ser red, yellow, green, blue o wild.");
  }

  if (!data.value || typeof data.value !== "string" || data.value.trim() === "") {
    errors.push("El valor de la carta es obligatorio.");
  }

  if (data.gameId === undefined || data.gameId === null) {
    errors.push("La carta debe pertenecer a un juego (gameId es obligatorio).");
  }

  return { isValid: errors.length === 0, errors };
};
