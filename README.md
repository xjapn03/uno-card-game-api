# UNO Capstone — Backend Funcional en Node.js

Proyecto final de la materia Programación 4. Consiste en desarrollar el backend de una versión digital del juego de cartas **UNO**, aplicando principios de **programación funcional**: funciones puras, inmutabilidad de datos y mínimos efectos secundarios.

## Objetivo del proyecto

Construir una API REST en Node.js que permita:

- Gestionar jugadores.
- Gestionar partidas (juegos).
- Gestionar las cartas de cada partida.
- Registrar y consultar los scores históricos de los jugadores.

Todo esto respetando una **arquitectura de tres capas** (presentación, lógica de negocio y acceso a datos), usando un **ORM** para la persistencia y priorizando funciones puras siempre que sea posible.


## Arquitectura planeada

```
src/
  config/        -> configuración de entorno y base de datos
  models/        -> definición de entidades (Sequelize)
  repositories/  -> acceso a datos (única capa que habla con Sequelize)
  services/      -> lógica de negocio y validaciones (funciones puras)
  controllers/   -> capa de presentación (traduce HTTP <-> negocio)
  routes/        -> definición de endpoints
  app.js         -> configuración de Express
  server.js      -> punto de entrada, conecta DB y levanta el servidor
```

**Flujo de una petición:** `routes -> controller -> service -> repository -> modelo (Sequelize) -> base de datos`

Cada capa solo conoce a la capa inmediatamente inferior, lo que facilita testear, mantener y escalar el proyecto.

## Entidades y endpoints planeados

| Entidad | Endpoint base | Estado |
|---|---|---|
| Players | `/api/players` | Implementado |
| Games | `/api/games` | Pendiente |
| Cards | `/api/cards` | Pendiente |
| Scores | `/api/scores` | Pendiente |

## Requisitos

- Node.js 18+
- Base de datos PostgreSQL

## Instalación y ejecución

```bash
# Instalar dependencias
npm install

# Configurar variables de entorno
cp .env.example .env

# Levantar el servidor en modo desarrollo
npm run dev
```

El servidor corre por defecto en `http://localhost:3000`. Puedes verificar que está activo con:

```
GET http://localhost:3000/health
```