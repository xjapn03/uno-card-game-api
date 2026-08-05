import {
  createCard,
  findAllCards,
  findCardById,
  updateCardById,
  deleteCardById,
} from "../repositories/card.repository.js";
import { ForeignKeyViolationError } from "../errors/index.js";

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

// Convierte errores de dominio lanzados por el repository en el contrato
// de respuesta del service. Los errores desconocidos se re-lanzan.
const toResult = async (operation) => {
  try {
    return { success: true, data: await operation() };
  } catch (error) {
    if (error instanceof ForeignKeyViolationError) {
      return { success: false, errors: [error.message] };
    }
    throw error;
  }
};

export const registerCard = async (cardData) => {
  const { isValid, errors } = validateCardData(cardData);
  if (!isValid) {
    return { success: false, errors };
  }

  return toResult(() => createCard(cardData));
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

  const result = await toResult(() => updateCardById(id, cardData));
  if (!result.success) {
    return result;
  }

  if (!result.data) {
    return { success: false, errors: ["Carta no encontrada."] };
  }

  return result;
};

export const removeCard = async (id) => {
  const wasDeleted = await deleteCardById(id);
  if (!wasDeleted) {
    return { success: false, errors: ["Carta no encontrada."] };
  }
  return { success: true };
};
