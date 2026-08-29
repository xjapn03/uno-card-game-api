import { Score } from "../../../src/models/score.model.js";

// H30: el modelo de scores define una constraint unica (gameId, playerId)
// para que sea IMPOSIBLE registrar dos veces la victoria de la misma partida
// (aunque dos eventos concurrentes intenten finalizarla).
describe("score.model (H30: idempotencia de victorias)", () => {
  test("define un indice unico sobre (gameId, playerId)", () => {
    // Act
    const uniqueIndex = (Score.options.indexes || []).find(
      (index) =>
        index.unique === true &&
        index.fields.includes("gameId") &&
        index.fields.includes("playerId")
    );

    // Assert
    expect(uniqueIndex).toBeDefined();
  });

  test("el indice unico es la unica constraint de ese tipo en el modelo", () => {
    // Act
    const uniqueIndexes = (Score.options.indexes || []).filter((index) => index.unique);

    // Assert: exactamente el compuesto (gameId, playerId).
    expect(uniqueIndexes).toHaveLength(1);
    expect(uniqueIndexes[0].fields).toEqual(expect.arrayContaining(["gameId", "playerId"]));
  });
});
