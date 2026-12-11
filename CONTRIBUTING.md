# Contributing to Game Board Arena

Thank you for contributing! Please follow these guidelines to keep the codebase consistent, strictly typed, and easy to review.

## Development Setup

1. Ensure Node.js matches `.nvmrc` (`26`) and `pnpm` (`>= 10.0.0`) is installed.
2. Install dependencies and Husky hooks:

   ```bash
   pnpm install
   ```

3. Verify the baseline checks pass before making changes:

   ```bash
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm build
   ```

## Branching & Commit Conventions

- Branch from `main` using `<type>/<issue-number>-<short-slug>`:
  - `feat/` (`feat` commits) — new features
  - `bug/` (`fix` commits) — bug fixes
  - `docs/` (`docs` commits) — documentation
  - `ci/` (`ci` commits) — CI/CD workflows
  - `chore/` (`chore` commits) — tooling, maintenance, infra
- Commits must follow [Conventional Commits](https://www.conventionalcommits.org/), enforced locally by `commitlint` via Husky's `commit-msg` hook (e.g., `feat: add Tic-Tac-Toe module (#11)`).
- Pre-commit hooks run `lint-staged` (ESLint + Prettier) on staged files.

## Coding Standards

- TypeScript `strict: true` and `noUncheckedIndexedAccess: true` are enabled globally in `tsconfig.base.json`.
- `@typescript-eslint/no-explicit-any` is an error. Do not disable strict lint rules without clear justification.
- Keep `packages/game-engine` and `packages/game-ai` pure and deterministic so they run identically in Node.js and browser Web Workers.
- Write focused Vitest tests for every behavior change.

## Pull Request Process

1. Open a pull request against `main` using `.github/pull_request_template.md`.
2. Reference the linked issue (`Closes #<number>`).
3. Include test evidence for `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.
4. Ensure all CI checks pass before merging.
