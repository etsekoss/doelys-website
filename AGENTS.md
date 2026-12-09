# DOELYS — Agent instructions

## References and documentation

Read the relevant reference before changing the project:
- `docs/architecture.md`: technical architecture, structural decisions, security and operations.
- `docs/roadmap.md`: functional scope, delivered/planned features and open questions.
- `docs/contenus.md`: French/English editorial reference and approval status.

Keep exactly these three main Markdown documents in `docs/`. Preserve `docs/api/openapi.json`, the technical READMEs and original design/specification assets. Update existing documents; do not create any new Markdown file without the project owner's explicit authorization, including per-module, per-lot, validation or intervention reports. Send progress, actual test results and proposed Conventional Commit messages directly in the conversation.

Record missing or contradictory requirements in the open questions section of `docs/roadmap.md`; do not invent requirements or change approved specifications without authorization. Propose documentation deletions before executing them unless already explicitly authorized. Changes to agent instructions require the project owner's explicit authorization. Tool-specific files must refer here rather than repeat project rules.

## Scope and implementation

- Communicate with the project owner in French. Write source identifiers, technical comments and commit messages in English.
- Preserve the approved stack and frontend/backend independence. Consult the architecture before structural changes; justify new dependencies and avoid unnecessary infrastructure.
- Preserve approved French wording and meaning; publish English only after approval. Keep translated UI, metadata and errors centralized and equivalent.
- Follow the approved visual references and responsive/accessibility requirements. Preserve Marine & Arctic Blue; do not introduce green, redesign approved interfaces without permission, or invent claims, clients, metrics, offers or product functionality.
- Use strict TypeScript and modular components. Separate UI, content and application logic; centralize tokens and server-side API access, limit client rendering and handle relevant loading/empty/error/success states.
- Separate backend routes, services and validation; validate external inputs, return consistent errors/status codes and keep OpenAPI current.
- Keep secrets server-side and out of Git, responses and logs. Maintain placeholder environment examples, least privilege and explicit CORS policy; never disable a security control to bypass an error.

## Workflow and verification

Understand the requirement, inspect relevant files, state a short plan for significant work, implement only the authorized scope and run the relevant configured checks. Obtain approval for major architectural decisions. Preserve existing uncommitted changes and other contributors' work.

Add meaningful tests for important business logic and API validation/error handling. Check FR/EN, keyboard access, responsive behavior and reduced motion where affected. Report failures and unresolved issues; never claim an unexecuted check passed. Never send real emails in development or tests. Commands are in the technical READMEs; operational safeguards are in `docs/architecture.md`.

Maintain one repository at the project root and a stable main branch; use feature branches for significant changes. Do not commit, push, merge, force-push or rewrite history without explicit authorization. Request approval before destructive operations, production deployments or external service changes unless the specific action is already authorized.

The project owner has final decision authority.
