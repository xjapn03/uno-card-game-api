# UNO Card Game — API

![CI](https://github.com/xjapn03/uno-card-game-api/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/badge/License-MIT-green.svg)
![Node](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socket.io&logoColor=white)
![Jest](https://img.shields.io/badge/tests-622%20%7C%2045%20suites-C21325?logo=jest&logoColor=white)

REST + WebSocket backend for a digital **UNO** card game. Built with a layered, test-first architecture: controllers → services → repositories, typed domain validators, and a functional core for the game rules.

## Overview

The API owns authentication, game sessions, the UNO rule engine, real-time state propagation and player statistics. The front end consumes both a REST contract and Socket.IO events.

## Features

- **Authentication:** JWT (sign/verify with `jti`) plus a token blacklist for logout/revocation.
- **Game engine:** deck handling, turn order, UNO calls, draws, direction changes, scoring, and validated moves.
- **Real-time:** Socket.IO rooms per game; state updates for deals, plays, draws and challenges.
- **Persistence:** Sequelize models and migrations on PostgreSQL; repository layer isolates SQL.
- **Functional core:** Ramda-based helpers for filters, pipes and accumulators; memoized lookups.
- **Operational quality:** structured logging (Winston), rate limiting, Helmet, CORS and centralized error handling.
- **Testing:** 622 tests across 45 suites (unit + integration) with >80% coverage; SonarCloud quality gate.

## Architecture

```mermaid
flowchart LR
    C[REST / Socket client] --> R[Routes & controllers]
    R --> S[Services]
    S --> V[Domain validators]
    S --> P[Repositories]
    P --> DB[(PostgreSQL / Sequelize)]
    R --> W[Socket.IO gateway]
    W --> S
```

## Tech stack

| Area | Technology |
|---|---|
| Runtime | Node.js 22, ES modules |
| HTTP | Express 5 |
| Persistence | PostgreSQL 15, Sequelize 6 |
| Real-time | Socket.IO 4.8 |
| Auth | jsonwebtoken, bcryptjs |
| Testing | Jest, Supertest |
| Quality | ESLint, SonarCloud, GitHub Actions |

## Getting started

### Prerequisites
- Node.js 22+
- PostgreSQL 15+ (or Docker)

### Local

```bash
cp .env.example .env      # set DB_* and JWT_SECRET
npm ci
npm run migrate
npm run dev               # http://localhost:3000
```

### Docker

```bash
docker compose up --build
```

## Testing

```bash
npm test                  # unit + integration
npm run test:e2e          # end-to-end (requires the API running)
npm test -- --coverage
```

## CI/CD

- `.github/workflows/ci.yml` — installs, runs tests with coverage, builds the npm package and uploads artifacts on every push/PR to `main` and `develop`.
- `.github/workflows/release.yml` — on `v*` tags, packages the service and publishes a GitHub Release with generated notes.

## Project structure

```
src/
├── app.js / server.js     HTTP + Socket.IO bootstrap
├── config/                environment, database, logger
├── controllers/           request handlers
├── services/              business logic (game engine)
├── repositories/          data access
├── models/                Sequelize models
├── validators/            domain validation
├── middlewares/           auth, errors, rate limiting
├── sockets/               real-time gateway
└── monads/                functional helpers
```

## License

MIT — see [LICENSE](./LICENSE).
