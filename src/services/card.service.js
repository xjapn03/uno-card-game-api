import {
  createCard,
  findAllCards,
  findCardById,
  updateCardById,
  deleteCardById,
} from "../repositories/card.repository.js";

// Capa de logica de negocio. Aqui viven las reglas y validaciones,
// separadas del acceso a datos (repository) y de HTTP (controller).

const VALID_COLORS = ["red", "yellow", "green", "blue", "wild"];

// Funcion pura: no depende de nada externo, solo transforma su entrada.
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

export const registerCard = async (cardData) => {
  const { isValid, errors } = validateCardData(cardData);
  if (!isValid) {
    return { success: false, errors };
  }

  const card = await createCard(cardData);
  return { success: true, data: card };
};

export const listCards = async () => {
  const cards = await findAllCards();
  return { success: true, data: cards };
};

export const getCard = async (id) => {
  const card = await findCardById(id);
  if (!card) {
    return { success: false, errors: ["Carta no encontrada."] };
  }
  return { success: true, data: card };
};

export const editCard = async (id, cardData) => {
  const { isValid, errors } = validateCardData(cardData);
  if (!isValid) {
    return { success: false, errors };
  }

  const updatedCard = await updateCardById(id, cardData);
  if (!updatedCard) {
    return { success: false, errors: ["Carta no encontrada."] };
  }

  return { success: true, data: updatedCard };
};

export const removeCard = async (id) => {
  const wasDeleted = await deleteCardById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Carta no encontrada."] };
  }
  return { success: true };
};
