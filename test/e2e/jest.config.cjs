const path = require('path');

// rootDir = raiz del repo: Jest resuelve sus modulos internos (testRunner,
// testEnvironment) de forma relativa a rootDir. Con rootDir apuntando a
// test/e2e fallaba la resolucion.
module.exports = {
  rootDir: path.resolve(__dirname, '..', '..'),
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/e2e/*.e2e.test.js'],
  globalSetup: '<rootDir>/test/e2e/globalSetup.cjs',
  globalTeardown: '<rootDir>/test/e2e/globalTeardown.cjs',
  maxWorkers: 1,
  testTimeout: 120000,
  verbose: true,
};
