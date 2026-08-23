// Funciones puras: validan los datos de autenticacion sin tocar nada externo.

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

export const validateRegisterData = (data) => {
  const errors = [];

  if (!data.username || typeof data.username !== "string" || data.username.trim() === "") {
    errors.push("El nombre de usuario es obligatorio.");
  } else if (data.username.trim().length < 3) {
    errors.push("El nombre de usuario debe tener al menos 3 caracteres.");
  }

  if (!data.email || typeof data.email !== "string" || !EMAIL_REGEX.test(data.email)) {
    errors.push("El email debe ser un correo valido.");
  }

  if (!data.password || typeof data.password !== "string") {
    errors.push("La contrasena es obligatoria.");
  } else if (data.password.length < 8) {
    errors.push("La contrasena debe tener al menos 8 caracteres.");
  }

  return { isValid: errors.length === 0, errors };
};

export const validateLoginData = (data) => {
  const errors = [];

  if (!data.username || typeof data.username !== "string" || data.username.trim() === "") {
    errors.push("El nombre de usuario es obligatorio.");
  }

  if (!data.password || typeof data.password !== "string") {
    errors.push("La contrasena es obligatoria.");
  }

  return { isValid: errors.length === 0, errors };
};
