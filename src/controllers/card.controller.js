import {
  registerCard,
  listCards,
  getCard,
  editCard,
  removeCard,
} from "../services/card.service.js";

// Capa de presentacion: traduce HTTP <-> logica de negocio.
// No contiene reglas de negocio ni acceso a datos.

export const createCardHandler = async (req, res) => {
  const result = await registerCard(req.body);

  if (!result.success) {
    return res.status(400).json({ errors: result.errors });
  }

  return res.status(201).json(result.data);
};

export const getAllCardsHandler = async (_req, res) => {
  const result = await listCards();
  return res.status(200).json(result.data);
};

export const getCardByIdHandler = async (req, res) => {
  const result = await getCard(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const updateCardHandler = async (req, res) => {
  const result = await editCard(req.params.id, req.body);

  if (!result.success) {
    const statusCode = result.errors[0] === "Carta no encontrada." ? 404 : 400;
    return res.status(statusCode).json({ errors: result.errors });
  }

  return res.status(200).json(result.data);
};

export const deleteCardHandler = async (req, res) => {
  const result = await removeCard(req.params.id);

  if (!result.success) {
    return res.status(404).json({ errors: result.errors });
  }

  return res.status(204).send();
};
