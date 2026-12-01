// Funcion pura de la regla UNO: "esta carta se puede jugar sobre la superior?".
// Regla del juego: coincide si comparten COLOR, NUMERO o SIMBOLO; los
// comodines (wild) siempre son jugables. No hace I/O ni conoce el estado:
// recibe las cartas y el color activo y devuelve un booleano (caja negra).
//
// `activeColor`: color elegido cuando se jugo un comodin. Sobre un comodin en
// la pila, una carta (no comodin) solo es jugable si su color coincide con el
// activo. Si no se eligio color (null), cualquier carta es jugable (backward
// compat con el comportamiento original).

// H28: unica fuente de verdad de los colores validos del mazo (los usa
// turn.service para exigir chosenColor en los comodines).
export const VALID_CARD_COLORS = ["red", "blue", "green", "yellow"];

export const isCardPlayable = (card, topCard, activeColor) => {
  if (card.color === "wild") return true; // comodin: siempre jugable
  if (!topCard) return true; // primer turno: cualquier carta es valida
  // Comodin en la pila: obliga al color activo elegido (o cualquier carta si
  // no se eligio un color).
  if (topCard.color === "wild") {
    return activeColor ? card.color === activeColor : true;
  }
  return card.color === topCard.color || card.value === topCard.value;
};
