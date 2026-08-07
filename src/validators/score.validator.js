// Funcion pura: valida los datos de un score sin tocar nada externo.

export const validateScoreData = (data) => {
  const errors = [];

  if (
    data.score === undefined ||
    data.score === null ||
    typeof data.score !== "number" ||
    !Number.isInteger(data.score) ||
    data.score < 0
  ) {
    errors.push("El score debe ser un numero entero positivo.");
  }

  if (data.playerId === undefined || data.playerId === null) {
    errors.push("El score debe estar asociado a un jugador (playerId es obligatorio).");
  }

  if (data.gameId === undefined || data.gameId === null) {
    errors.push("El score debe estar asociado a un juego (gameId es obligatorio).");
  }

  return { isValid: errors.length === 0, errors };
};
