// Errores de dominio: representan reglas del negocio en terminos del dominio
// y no de la capa de persistencia. Cada capa puede lanzarlos o atraparlos sin
// depender de detalles del ORM.

export class ForeignKeyViolationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ForeignKeyViolationError";
  }
}

// Mapa de tipo de error (por nombre de clase) -> codigo de estado HTTP.
// Abierto a extension (OCP): agregar un error nuevo es anadir una entrada
// sin modificar la logica del handler. Por defecto se devuelve 500.
const STATUS_BY_ERROR = {
  ForeignKeyViolationError: 400,
  SequelizeUniqueConstraintError: 409,
  SequelizeValidationError: 400,
};

// Devuelve el codigo de estado HTTP apropiado para un error.
// Usa error.name (no constructor.name) porque tanto Sequelize como los errores
// de dominio asignan `this.name = "..."` en la instancia.
export const errorStatus = (error) => STATUS_BY_ERROR[error?.name] || 500;
