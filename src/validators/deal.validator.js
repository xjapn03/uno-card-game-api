// Funcion pura: valida la FORMA de un reparto de cartas (Req. 1).
// No hace I/O ni toca la BD (regla dura de la arquitectura).
// Las reglas que dependen del estado del juego (juego activo, mazo
// suficiente) NO viven aqui: pertenecen al service porque requieren I/O.

export const validateDealRequest = ({ players, cardsPerPlayer }) => {
  const errors = [];

  if (!Array.isArray(players) || players.length === 0) {
    errors.push("Debe haber al menos un jugador para repartir.");
  }

  if (
    typeof cardsPerPlayer !== "number" ||
    !Number.isInteger(cardsPerPlayer) ||
    cardsPerPlayer <= 0
  ) {
    errors.push("cardsPerPlayer debe ser un entero mayor a 0.");
  }

  return { isValid: errors.length === 0, errors };
};
