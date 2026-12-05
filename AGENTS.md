
# DOELYS — Project Instructions

## 1. Project overview

DOELYS is a technology company specializing in
enterprise data platforms and data engineering.

Motto: Think higher. Build better.

The current project is the official corporate website
of DOELYS, designed to be scalable, maintainable,
accessible and production-ready.

## 2. Architecture

The project follows a monorepo structure with two
independent applications:

- frontend/: web application and user experience.
- backend/: API, business logic and server-side services.
- docs/: project documentation and specifications.

The frontend and backend must remain independently
developable, testable and deployable.

Do not merge them into a single full-stack application.

The technology stack is approved. Read before changing it:

- docs/architecture/architecture.md: how the parts work.
- docs/architecture/decisions.md: choices and reasons.

README.md gives the commands to run the project.

Do not introduce unnecessary infrastructure,
dependencies or architectural complexity.

## 3. Internationalization

The website must support French and English
from the beginning of development.

- Do not rewrite approved French content.
- Do not publish English content before its approval.
- Centralize translated content.
- Avoid hardcoded user-facing text in components.
- Translate navigation, forms, metadata and errors.
- Preserve the meaning of approved editorial content.
- Ensure both languages provide equivalent features.

Source code, identifiers, technical comments and
commit messages should be written in English.

Communicate with the project owner in French.

## 4. Documentation

The docs/ directory is the source of truth.
Start from its index, docs/README.md.

Consult the relevant documentation before implementing
a feature or modifying an existing interface.

If documentation is missing, outdated or contradictory,
report the issue instead of inventing requirements,
and record it in docs/architecture/points-ouverts.md.

Do not modify approved specifications or business
requirements without explicit authorization.

## 5. Design and user experience

Use the approved DOELYS V9 refined prototype
as the visual implementation reference.

Preserve the Marine & Arctic Blue design direction.

- Prioritize visual coherence and readability.
- Respect approved typography, colors and spacing.
- Build responsive interfaces.
- Ensure keyboard accessibility.
- Optimize performance on low-end devices.
- Respect reduced-motion preferences.
- Avoid generic SaaS layouts and unnecessary effects.
- Do not introduce green into the brand identity.
- Do not invent clients, metrics or business claims.

The final logo remains subject to approval.

Do not redesign approved interfaces without permission.

## 6. Frontend engineering

- Use strict TypeScript.
- Build modular and reusable components.
- Separate UI, content and application logic.
- Centralize design tokens.
- Centralize API communication.
- Minimize unnecessary client-side rendering.
- Handle loading, empty, success and error states.
- Keep secrets and private credentials on the server.

## 7. Backend engineering

- Separate API routes, services and validation.
- Validate all incoming data.
- Keep business logic independent of API handlers.
- Use appropriate HTTP status codes.
- Return consistent error responses.
- Document API contracts.
- Use environment variables for configuration.
- Never expose sensitive information in responses.

## 8. Security

- Never commit secrets, tokens or passwords.
- Maintain .env.example with placeholder values.
- Validate and sanitize external inputs as appropriate.
- Apply least-privilege access.
- Configure CORS with explicit allowed origins.
- Avoid exposing sensitive information in logs.
- Do not disable security controls to bypass errors.

Request approval before destructive operations,
production deployments or external service changes.

## 9. Git and version control

- Maintain a single Git repository at the project root.
- Do not create nested Git repositories.
- Keep the main branch stable.
- Use feature branches for significant changes.
- Follow Conventional Commits.
- Keep changes focused and reviewable.
- Preserve existing uncommitted user changes.

Do not commit, push, merge, force-push or rewrite
Git history without explicit authorization.

## 10. Testing and quality

- Follow the configured linting and formatting rules.
- Add tests for important business logic.
- Test API validation and error handling.
- Verify responsive behavior.
- Verify French and English functionality.
- Run relevant tests after changes.
- Report failing tests and unresolved issues.
- Never claim that unexecuted tests have passed.
- Never send real emails in development or tests.

## 11. Working methodology

Before implementing a significant change:

1. Understand the requirement.
2. Inspect relevant existing files and documentation.
3. Identify affected components and dependencies.
4. Propose a concise implementation plan.
5. Obtain approval for major architectural decisions.
6. Implement the authorized scope.
7. Run relevant checks and tests.
8. Summarize changes and remaining issues.

Do not expand the requested scope without approval.

Do not overwrite another agent's work or revert
existing changes without authorization.

Favor simple, maintainable solutions over
premature abstraction.

The project owner has final decision authority.
