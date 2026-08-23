// Funcion pura: valida la FORMA del payload de un desafio de UNO (Req. 5).
// No hace I/O. Solo exige que challengedUserId (a quien se desafia) sea un
// entero positivo. Las reglas de negocio (mano de 1 carta, no dijo UNO)
// dependen del estado del juego y viven en el service.

export const validateUnoChallenge = ({ challengedUserId }) => {
  const errors = [];

  if (!Number.isInteger(challengedUserId) || challengedUserId <= 0) {
    errors.push("El id del jugador desafiado es obligatorio.");
  }

  return { isValid: errors.length === 0, errors };
};
