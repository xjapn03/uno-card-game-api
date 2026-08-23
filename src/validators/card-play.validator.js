// Funcion pura de la regla UNO: "esta carta se puede jugar sobre la superior?".
// Regla del juego: coincide si comparten COLOR, NUMERO o SIMBOLO; los
// comodines (wild) siempre son jugables. No hace I/O ni conoce el estado:
// recibe las dos cartas y devuelve un booleano (caja negra, testable).

export const isCardPlayable = (card, topCard) => {
  if (card.color === "wild") return true; // comodin: siempre jugable
  if (!topCard) return true; // primer turno: cualquier carta es valida
  return card.color === topCard.color || card.value === topCard.value;
};
