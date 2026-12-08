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

Run all browser tests in Chromium, Firefox and WebKit (PowerShell):

```sh
./scripts/test-admin.ps1
./scripts/test-admin.ps1 -PlaywrightArgs 'e2e/contact.spec.ts','--project=chromium'   # A subset
```

The script starts a separate, disposable stack (`compose.test.yaml`: its own database, files, captured emails and networks without Internet access), creates temporary administrator accounts there, runs the tests, then removes the whole stack, even after a failure. The development database and files are never used. After an interruption, run `./scripts/test-admin.ps1 -CleanupOnly`. The test scanner reads the development signatures: start the development stack once beforehand. See [operations](docs/architecture.md#exploitation-locale).

Emails are simulated by default: the worker logs each one instead of sending it (`docker compose logs worker`). To change the settings, copy `backend/.env.example` to `backend/.env`. See [`frontend/`](frontend/README.md) and [`backend/`](backend/README.md) for checks.

## Project documentation

- [Architecture](docs/architecture.md): technical decisions, security and operations.
- [Roadmap](docs/roadmap.md): functional scope, delivered/planned features and open questions.
- [Editorial content](docs/contenus.md): French/English reference and approval status.
- [OpenAPI contract](docs/api/openapi.json): API schemas and responses.
