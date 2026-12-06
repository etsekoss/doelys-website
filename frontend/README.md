# Frontend

Next.js website. Docker runs it with the rest of the project. To run it alone, use Node.js 24:

```sh
npm ci
npm run dev         # http://localhost:3000
```

## Checks

```sh
npm run lint
npm run typecheck
npm run build
npm test            # Starts the production build, so build first
```

Browser tests run in Docker, against the site started by `docker compose up`. Run them from the project root:

```sh
docker compose run --rm --build e2e
docker compose run --rm --build e2e --project=chromium e2e/contact.spec.ts   # A subset
```
