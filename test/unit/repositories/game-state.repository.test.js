import { saveState, getState, resetState } from "../../../src/repositories/game-state.repository.js";

// Repositorio de estado mutable de la partida en curso.
// A diferencia de los demas repositorios (que hablan con Sequelize/PostgreSQL),
// este vive en MEMORIA (un Map por gameId). La decision de diseno esta
// documentada en el README: memoria + snapshot final en DB, suficiente para
// el capstone y mas simple que columnas JSONB.
describe("game-state.repository (estado en memoria)", () => {
  beforeEach(() => {
    // Aislamiento entre tests: vaciamos el "tablero" global.
    resetState();
  });

  test("getState retorna null para un juego sin estado guardado", () => {
    // Act / Assert
    expect(getState(999)).toBeNull();
  });

  test("saveState y getState persisten el estado por gameId", () => {
    // Arrange
    const state = { deck: [], hands: { 1: ["red-1"] }, discardPile: ["yellow-5"] };

    // Act
    saveState(1, state);

    // Assert
    expect(getState(1)).toBe(state);
  });

  test("los estados son independientes entre juegos (no se cruzan)", () => {
    // Arrange
    saveState(1, { hands: { 1: ["red-1"] } });
    saveState(2, { hands: { 5: ["blue-5"] } });

    // Act / Assert
    expect(getState(1)).toEqual({ hands: { 1: ["red-1"] } });
    expect(getState(2)).toEqual({ hands: { 5: ["blue-5"] } });
  });

  test("saveState sobrescribe el estado previo del mismo juego", () => {
    // Arrange
    saveState(1, { hands: { 1: ["red-1"] } });

    // Act
    saveState(1, { hands: { 1: ["green-3"] } });

    // Assert
    expect(getState(1)).toEqual({ hands: { 1: ["green-3"] } });
  });
});
