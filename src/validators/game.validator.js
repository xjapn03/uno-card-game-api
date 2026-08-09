// Funcion pura: valida los datos de un juego sin tocar nada externo.

const VALID_STATUSES = new Set(["waiting", "active", "finished"]);

export const validateGameData = (data) => {
  const errors = [];

  if (!data.title || typeof data.title !== "string" || data.title.trim() === "") {
    errors.push("El titulo es obligatorio.");
  }

  if (
    data.status !== undefined &&
    data.status !== null &&
    !VALID_STATUSES.has(data.status)
  ) {
    errors.push("El estado debe ser waiting, active o finished.");
  }

  if (
    data.maxPlayers !== undefined &&
    data.maxPlayers !== null &&
    (typeof data.maxPlayers !== "number" ||
      !Number.isInteger(data.maxPlayers) ||
      data.maxPlayers <= 0)
  ) {
    errors.push("El numero maximo de jugadores debe ser un entero positivo.");
  }

  return { isValid: errors.length === 0, errors };
};
