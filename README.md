# DOELYS

**Think higher. Build better.**

DOELYS is a technology company specializing in enterprise data platforms and data engineering. This repository contains the official DOELYS corporate website project. The site will present the company and its expertise in French and English, with accessibility, maintainability, and scalability as core requirements.

## Architecture

The project is organized as a monorepo with two independent applications. The frontend delivers the website and its user experience. The backend provides the API, business logic, and server-side services. The two applications are designed to be developed, tested, and deployed independently.

## Repository structure

| Directory | Purpose |
| --- | --- |
| `frontend/` | Website and user experience. |
| `backend/` | API, business logic, and server-side services. |
| `docs/` | Project specifications, design references, and approved editorial content. |

## Development

Only Docker is required. This starts the website, the API, the email worker and PostgreSQL, and reloads them when the code changes:

```sh
docker compose up --build --watch
```

| Service | Address |
| --- | --- |
| Website | http://localhost:3000, in French at `/fr` and in English at `/en` |
| API documentation | http://localhost:8000/docs |
| PostgreSQL | `localhost:5433`, user and database `doelys` |

Port 3000 must be free: stop any `npm run dev` first.

Run the browser tests in Chromium, Firefox and WebKit, inside Docker. This starts the stack if it is not running:

```sh
docker compose run --rm --build e2e
```

Emails are simulated by default: the worker logs each one instead of sending it (`docker compose logs worker`). To change the settings, copy `backend/.env.example` to `backend/.env`. See [`frontend/`](frontend/README.md) and [`backend/`](backend/README.md) for checks, and [`docs/`](docs/README.md) for the project documentation.
