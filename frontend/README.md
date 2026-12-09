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
npm test            # Unit tests in tests/, plus a smoke test of the production build: build first
```

The smoke test starts its own loopback HTTP server, with an explicit local cookie policy and an unreachable test API. It does not need a development account or a running backend and does not inherit their addresses or credentials.

Browser tests run in Docker on a separate, disposable stack, never against the development site or data. Run them from the repository root in PowerShell:

```powershell
./scripts/test-admin.ps1
./scripts/test-admin.ps1 -PlaywrightArgs 'e2e/contact.spec.ts','--project=chromium'   # A subset
```

The script creates temporary administrator accounts in that stack, without adding default credentials, then removes the stack. See [operations](../docs/architecture.md#exploitation-locale).
