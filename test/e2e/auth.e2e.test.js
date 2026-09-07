// ============================================================================
// FLUJO 1 — Autenticacion de usuario (E2E real: fetch -> Express -> PostgreSQL)
// ----------------------------------------------------------------------------
// Escenario de negocio: una persona llega al juego, crea su cuenta, inicia
// sesion, consulta su perfil y cierra sesion. Es la puerta de entrada de TODO
// el sistema: sin un JWT valido ningun endpoint de partida responde.
//
// Endpoints cubiertos:
//   POST /api/auth/register  (201 | 400 | 409)
//   POST /api/auth/login     (200 | 400 | 401)
//   GET  /api/auth/profile   (200 | 401)
//   POST /api/auth/logout    (200)
//
// Efectos secundarios verificados: el usuario queda persistido en PostgreSQL
// (el login posterior lo encuentra), el JWT refleja la identidad real de la BD
// y el logout revoca el token en la blacklist (reusarlo devuelve 401).
//
// Nota de rate limiting: register y login comparten un limiter de 20 fallos
// por IP cada 15 min (H27, solo cuentan los 4xx). Esta suite provoca 6 a
// proposito para cubrir los caminos de error; el presupuesto nunca se agota.
// ============================================================================

import {
  apiFetch,
  expectStatus,
  createAuthenticatedUser,
  registerUser,
  loginUser,
  logoutUser,
  decodeJwtPayload,
  uniqueUsername,
  TEST_PASSWORD,
} from "./helpers.js";

describe("Flujo 1 — Autenticacion de usuario", () => {
  test("ciclo completo: registro (201) -> login (200) -> perfil (200) -> logout (200) -> token revocado (401)", async () => {
    // Arrange: identidad unica de esta corrida (prefijo e2e_, sufijo de run).
    const username = uniqueUsername("ciclo");
    const email = `${username}@e2e.uno`;

    // Act 1: registro de la cuenta.
    const register = await registerUser({ username, email, password: TEST_PASSWORD });

    // Assert 1: 201 + mensaje de exito. El contrato NO devuelve token aqui:
    // la sesion se obtiene con login (separacion registro/autenticacion).
    expectStatus(register, 201);
    expect(register.body).toEqual({ message: "User registered successfully" });

    // Act 2: login con las credenciales recien creadas.
    const login = await loginUser(username, TEST_PASSWORD);

    // Assert 2: 200 + access_token cuyo payload refleja la identidad REAL
    // persistida (userId numerico de la BD, username y email exactos). El jti
    // es el identificador unico que hace posible la revocacion del logout.
    expectStatus(login, 200);
    expect(typeof login.body.access_token).toBe("string");

    const token = login.body.access_token;
    const payload = decodeJwtPayload(token);
    expect(payload.username).toBe(username);
    expect(payload.email).toBe(email);
    expect(Number.isInteger(payload.userId)).toBe(true);
    expect(typeof payload.jti).toBe("string");
    expect(payload.exp).toBeGreaterThan(payload.iat);

    // Act 3: perfil con el token.
    const profile = await apiFetch("/api/auth/profile", { token });

    // Assert 3: 200 + datos propios. El hash de la contrasena NUNCA se expone.
    expectStatus(profile, 200);
    expect(profile.body).toEqual({ username, email });

    // Act 4: logout (revoca el jti en la tabla blacklisted_tokens).
    const logout = await logoutUser(token);
    expectStatus(logout, 200);
    expect(logout.body).toEqual({ message: "User logged out successfully" });

    // Assert 5 (efecto secundario clave): el token revocado ya no autentica.
    // Sin blacklist, un JWT firmado seguiria siendo valido hasta su expiracion.
    const afterLogout = await apiFetch("/api/auth/profile", { token });
    expectStatus(afterLogout, 401);
    expect(afterLogout.body).toEqual({ error: "Token invalido." });
  });

  test("rechaza el registro duplicado con 409 (username y email son unicos)", async () => {
    // Arrange: usuario ya registrado y con sesion activa.
    const existing = await createAuthenticatedUser("dup");

    // Act 1: intento de registro con el MISMO username y otro email.
    const sameUsername = await registerUser({
      username: existing.username,
      email: `${uniqueUsername("otro")}@e2e.uno`,
      password: TEST_PASSWORD,
    });

    // Assert 1: 409 (conflicto), no 400 — el dato es valido pero ya existe.
    expectStatus(sameUsername, 409);
    expect(sameUsername.body.errors).toContain("El nombre de usuario ya esta registrado.");

    // Act 2: intento con username distinto pero el MISMO email.
    const sameEmail = await registerUser({
      username: uniqueUsername("otro"),
      email: existing.email,
      password: TEST_PASSWORD,
    });

    // Assert 2: tambien 409. Ambas unicidades se protegen a nivel de negocio
    // (ademas de la constraint de la BD).
    expectStatus(sameEmail, 409);
    expect(sameEmail.body.errors).toContain("El email ya esta registrado.");
  });

  test("valida el formulario de registro con 400 y lista todos los errores", async () => {
    // Arrange/Act: username corto, email invalido y contrasena corta a la vez.
    const response = await registerUser({
      username: "ab",
      email: "no-es-correo",
      password: "123",
    });

    // Assert: 400 + los tres mensajes del validador puro (user.validator.js).
    // Se devuelven TODOS los errores juntos: el frontend puede marcar cada
    // campo en un solo viaje (mejor UX que validar de a uno).
    expectStatus(response, 400);
    expect(response.body.errors).toEqual([
      "El nombre de usuario debe tener al menos 3 caracteres.",
      "El email debe ser un correo valido.",
      "La contrasena debe tener al menos 8 caracteres.",
    ]);
  });

  test("devuelve 401 generico ante credenciales invalidas (no permite enumerar usuarios)", async () => {
    // Arrange: usuario real registrado en esta corrida.
    const user = await createAuthenticatedUser("cred");

    // Act 1: contrasena incorrecta para un usuario que SI existe.
    const wrongPassword = await loginUser(user.username, "WrongPassword999");
    // Act 2: contrasena correcta para un usuario que NO existe.
    const unknownUser = await loginUser(uniqueUsername("fantasma"), TEST_PASSWORD);

    // Assert: MISMO codigo y MISMO mensaje en ambos casos. Si el servidor
    // dijera "usuario no existe" en uno y "contrasena invalida" en el otro, un
    // atacante podria enumerar cuentas validas. Es una decision de seguridad,
    // no un detalle cosmetico.
    expectStatus(wrongPassword, 401);
    expectStatus(unknownUser, 401);
    expect(wrongPassword.body).toEqual({ errors: ["Invalid credentials"] });
    expect(unknownUser.body).toEqual(wrongPassword.body);
  });

  test("valida el login incompleto con 400 antes de comparar credenciales", async () => {
    // Arrange/Act: login sin el campo password.
    const response = await apiFetch("/api/auth/login", {
      method: "POST",
      body: { username: uniqueUsername("sinpass") },
    });

    // Assert: 400 de validacion (no 401). La forma del request se comprueba
    // ANTES de ir a la BD: se ahorra una consulta y no se consume presupuesto
    // del comparador bcrypt.
    expectStatus(response, 400);
    expect(response.body.errors).toContain("La contrasena es obligatoria.");
  });

  test("protege los endpoints de partida: 401 sin token y 401 con token inventado", async () => {
    // Act 1: POST /api/games sin header Authorization.
    const noToken = await apiFetch("/api/games", {
      method: "POST",
      body: { title: "Sala sin auth", maxPlayers: 2 },
    });

    // Assert 1: el middleware de autenticacion corta ANTES del validador de
    // negocio y antes de crear nada en la BD (mensaje con shape { error }).
    expectStatus(noToken, 401);
    expect(noToken.body).toEqual({ error: "Token no proporcionado." });

    // Act 2: token con estructura de JWT pero firma inventada.
    const garbage = await apiFetch("/api/games", {
      method: "POST",
      token: "no.es.un-jwt",
      body: { title: "Sala con token falso", maxPlayers: 2 },
    });

    // Assert 2: 401 por firma invalida. El servidor NUNCA confía en el
    // contenido del token sin verificarlo contra JWT_SECRET.

    expectStatus(garbage, 401);
    expect(garbage.body.error).toMatch(/Token invalido/);
  });
});
