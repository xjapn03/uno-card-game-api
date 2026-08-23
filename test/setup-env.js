// Setup de Jest: corre ANTES de importar los modulos.
// NODE_ENV=test evita: (1) que el logger escriba a disco (winston-daily-rotate
// solo corre fuera de test) y (2) que Sequelize loguee SQL en consola.
// LOG_LEVEL=error silencia los logs info (morgan) durante los tests.
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "error";
