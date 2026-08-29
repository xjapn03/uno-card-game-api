import rateLimit from "express-rate-limit";

// H27: fuerza bruta sobre /auth/* (login/register).
// - `skipSuccessfulRequests: true`: SOLO cuentan los intentos FALLIDOS (4xx).
//   El objetivo del limiter es frenar adivinacion de credenciales, no los
//   flujos legitimos (login/register exitosos). Sin esto, la suite E2E
//   (registro = register + login por usuario, ~20 requests por corrida)
//   agotaba el presupuesto en 2-3 corridas seguidas y caia en 429.
// - 20 fallos / 15 min por IP: coincide con la cifra clasica de la auditoria
//   (5/min) sin castigar a un aula que comparte IP de salida (NAT).
// Detras de nginx se honra X-Forwarded-For (trust proxy en app). El mensaje
// usa el shape { errors: [...] } del resto de la API.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { errors: ["Demasiados intentos. Intenta de nuevo en unos minutos."] },
  statusCode: 429,
});
