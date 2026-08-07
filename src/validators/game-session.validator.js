// Funcion pura: valida los datos para crear un juego de sesion.

export const validateCreateGameData = (data) => {
  const errors = [];

  if (!data.title || typeof data.title !== "string" || data.title.trim() === "") {
    errors.push("El titulo es obligatorio.");
  }

  if (
    data.maxPlayers === undefined ||
    data.maxPlayers === null ||
    typeof data.maxPlayers !== "number" ||
    !Number.isInteger(data.maxPlayers) ||
    data.maxPlayers < 2
  ) {
    errors.push("El numero maximo de jugadores debe ser un entero mayor o igual a 2.");
  }

  return { isValid: errors.length === 0, errors };
};
