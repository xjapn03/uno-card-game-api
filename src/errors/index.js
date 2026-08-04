// Errores de dominio: representan reglas del negocio en terminos del dominio
// y no de la capa de persistencia. Cada capa puede lanzarlos o atraparlos sin
// depender de detalles del ORM.

export class ForeignKeyViolationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ForeignKeyViolationError";
  }
}
