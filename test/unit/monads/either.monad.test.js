import { Either } from "../../../src/monads/either.monad.js";

// Helper: convierte un Either en un objeto plano para comparar facilmente.
// Como los Either son inmutables por convencion, la igualdad se verifica
// por (tag, value) en vez de por referencia.
const toPlain = async (either) => {
  const resolved = await either;
  return resolved.fold(
    (error) => ({ tag: "Left", value: error }),
    (value) => ({ tag: "Right", value })
  );
};

const timesTwo = (n) => n * 2;
const plusOne = (n) => n + 1;
const doubleOk = (n) => Either.of(n * 2);

describe("Either: construccion", () => {
  test("right/of crean un Either exitoso", () => {
    expect(Either.of(42).isRight()).toBe(true);
    expect(Either.right(42).isLeft()).toBe(false);
  });

  test("left crea un Either fallido", () => {
    const err = { statusCode: 404, errors: ["No encontrado."] };
    expect(Either.left(err).isLeft()).toBe(true);
    expect(Either.left(err).isRight()).toBe(false);
  });
});

describe("Either como Functor (leyes)", () => {
  test("ley de identidad: e.map(x => x) == e", async () => {
    const source = Either.of({ gameId: 7, status: "waiting" });
    expect(await toPlain(source.map((x) => x))).toEqual(await toPlain(source));
  });

  test("ley de composicion: e.map(f).map(g) == e.map(x => g(f(x)))", async () => {
    const source = Either.of(5);
    expect(await toPlain(source.map(plusOne).map(timesTwo))).toEqual(
      await toPlain(source.map((x) => timesTwo(plusOne(x))))
    );
  });

  test("map no toca un Left (cortocircuito en el functor)", async () => {
    const left = Either.left("boom");
    expect(await toPlain(left.map(timesTwo))).toEqual(await toPlain(left));
  });

  test("map transforma el valor de Right", async () => {
    expect(await toPlain(Either.of(5).map(timesTwo))).toEqual({
      tag: "Right",
      value: 10,
    });
  });
});

describe("Either como Monad (leyes)", () => {
  test("identidad izquierda: of(x).chain(f) == f(x)", async () => {
    expect(await toPlain(Either.of(3).chain(doubleOk))).toEqual(
      await toPlain(doubleOk(3))
    );
  });

  test("identidad derecha: e.chain(of) == e", async () => {
    const source = Either.of({ gameId: 7 });
    expect(await toPlain(source.chain(Either.of))).toEqual(await toPlain(source));
  });

  test("asociatividad: e.chain(f).chain(g) == e.chain(x => f(x).chain(g))", async () => {
    const source = Either.of(2);
    const addThree = (n) => Either.of(n + 3);
    const mulTen = (n) => Either.of(n * 10);

    const left = await toPlain(source.chain(addThree).chain(mulTen));
    const right = await toPlain(source.chain((x) => addThree(x).chain(mulTen)));
    expect(left).toEqual(right);
    expect(left).toEqual({ tag: "Right", value: 50 });
  });

  test("chain cortocircuita: si un paso devuelve Left, los siguientes NO se ejecutan", async () => {
    const executed = [];
    const result = await Either.pipe(
      Either.of(1),
      async (n) => {
        executed.push("step1");
        return Either.left({ statusCode: 404, errors: ["fallo"] });
      },
      async (n) => {
        executed.push("step2");
        return Either.of(n + 1);
      }
    );

    expect(executed).toEqual(["step1"]);
    expect(await toPlain(result)).toEqual({
      tag: "Left",
      value: { statusCode: 404, errors: ["fallo"] },
    });
  });

  test("chain soporta funciones asincronas (Promise<Either>)", async () => {
    const result = await Either.of(5).chain(async (n) => Either.of(n * 2));
    expect(await toPlain(result)).toEqual({ tag: "Right", value: 10 });
  });
});

describe("Either: catching", () => {
  test("captura excepciones sincronas como Left", async () => {
    const result = Either.catching(() => {
      throw new Error("algo fallo");
    });
    expect(await toPlain(result)).toMatchObject({ tag: "Left" });
    expect((await toPlain(result)).value.message).toBe("algo fallo");
  });

  test("captura rechazos de una Promise como Left", async () => {
    const result = Either.catching(() => Promise.reject(new Error("async fail")));
    expect(await toPlain(result)).toMatchObject({ tag: "Left" });
  });

  test("envuelve el valor exitoso en Right", async () => {
    expect(await toPlain(Either.catching(() => 42))).toEqual({ tag: "Right", value: 42 });
    expect(await toPlain(Either.catching(() => Promise.resolve(7)))).toEqual({
      tag: "Right",
      value: 7,
    });
  });
});

describe("Either: fromValidation y fold", () => {
  test("fromValidation: valido -> Right(null)", () => {
    expect(Either.fromValidation({ isValid: true, errors: [] }).isRight()).toBe(true);
  });

  test("fromValidation: invalido -> Left con statusCode y errors", () => {
    const either = Either.fromValidation({ isValid: false, errors: ["Falta el titulo."] }, 400);
    expect(either.fold((e) => e, () => null)).toEqual({
      statusCode: 400,
      errors: ["Falta el titulo."],
    });
  });

  test("fold ejecuta la rama correcta", () => {
    const right = Either.of("ok");
    const left = Either.left("err");
    expect(right.fold(() => "left", (v) => `right:${v}`)).toBe("right:ok");
    expect(left.fold((e) => `left:${e}`, () => "right")).toBe("left:err");
  });

  test("getOrElse devuelve el valor o el default", () => {
    expect(Either.of(5).getOrElse(0)).toBe(5);
    expect(Either.left("err").getOrElse(0)).toBe(0);
  });
});

describe("Either: pipe (pipeline monadica)", () => {
  test("ejecuta todos los pasos cuando ninguno falla", async () => {
    const result = await Either.pipe(
      Either.of(1),
      (n) => Either.of(n + 1),
      (n) => Either.of(n * 10)
    );
    expect(await toPlain(result)).toEqual({ tag: "Right", value: 20 });
  });

  test("se detiene en el primer Left", async () => {
    const result = await Either.pipe(
      Either.of(1),
      (n) => (n > 0 ? Either.left({ statusCode: 409 }) : Either.of(n)),
      (n) => Either.of(n + 100)
    );
    expect(await toPlain(result)).toEqual({ tag: "Left", value: { statusCode: 409 } });
  });

  test("soporta pasos asincronos", async () => {
    const result = await Either.pipe(
      Either.of(1),
      async (n) => Either.of(n + 1),
      async (n) => Either.of(n * 3)
    );
    expect(await toPlain(result)).toEqual({ tag: "Right", value: 6 });
  });
});