// Funcion pura: valida los datos de un jugador sin tocar nada externo.

export const validatePlayerData = (data) => {
  const errors = [];

  if (!data.name || typeof data.name !== "string" || data.name.trim() === "") {
    errors.push("El nombre es obligatorio.");
  }

  if (!data.email || typeof data.email !== "string") {
    errors.push("El email es obligatorio.");
  }

  if (data.age !== undefined && (typeof data.age !== "number" || data.age < 0)) {
    errors.push("La edad debe ser un numero positivo.");
  }

  return { isValid: errors.length === 0, errors };
};
