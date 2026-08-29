import rateLimit from "express-rate-limit";

// H27: fuerza bruta sobre /auth/* (login/register). Limite conservador a
// proposito: 20 intentos / 15 min por IP. En un aula/demo varios estudiantes
// suelen compartir IP de salida (NAT), asi que 5/min (la cifra clasica)
// bloquearia a toda la clase; 20/15min frena ataques reales sin castigar el
// uso legitimo. Detras de nginx se honra X-Forwarded-For (trust proxy en app).
// El mensaje usa el shape { errors: [...] } del resto de la API.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { errors: ["Demasiados intentos. Intenta de nuevo en unos minutos."] },
  statusCode: 429,
});
