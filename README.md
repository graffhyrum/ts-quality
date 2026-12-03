# ts-quality

[![CI](https://github.com/graffhyrum/ts-quality/actions/workflows/ci.yml/badge.svg)](https://github.com/graffhyrum/ts-quality/actions/workflows/ci.yml)

Private Bun workspace. The root package is `ts-quality` (`"private": true`, `"packageManager": "bun@1.4.5"`, `"type": "module"`). `workspaces` is `packages/*` and `templates/*`. `bunfig.toml` sets `linker = "isolated"`. CI installs Bun 1.4.5, the same pin as `packageManager`.

Those globs are directories in this repo:

- `packages/crap4ts`
- `packages/deslop-please-ts`
- `packages/file-selector`
- `packages/mutate4ts`
- `packages/rule-validator`
- `packages/stepdown-rule`
- `templates/ts-template`

Root tooling lives in `scripts/`. How the packages were merged, and the other CI gates, are in [docs/MIGRATION.md](docs/MIGRATION.md).

## vet

`bun run vet` is the single gate (`scripts/vet.ts`). It runs, in order:

1. `bun audit`
2. `bun run check:root` (format, lint, typecheck, and `bun test ./scripts`)
3. `scripts/vet-all.ts`
4. `scripts/vet-all.ts --plain-tests`
5. `scripts/smoke-export.ts` in a fresh temp directory

`scripts/vet-all.ts` reads `workspaces` from the root `package.json`. It keeps every matched directory whose own `package.json` defines a `vet` script, and sorts those paths. For each directory it starts a separate process with that directory as `cwd`: `bun run vet`, then each extra script named for that path in `EXTRA_GATES` (`scripts/lib/workspace.ts`). It logs `vet-all: <dir> <command> -> <exit>`. If any command exits non-zero, the process exits 1.

`EXTRA_GATES`:

| Directory | After `vet` |
| --- | --- |
| `packages/rule-validator` | `check` |
| `packages/stepdown-rule` | `lint`, `compile:release` |
| `packages/crap4ts` | `fmt:check` |
| `packages/mutate4ts` | `fmt:check`, `build` |
| `templates/ts-template` | `build` |

`packages/deslop-please-ts` and `packages/file-selector` are not listed there, so only their `vet` script runs.

`scripts/vet-all.ts` also accepts `--plain-tests` and directory suffixes. `--plain-tests` runs `bun test` in each selected directory instead of the gates above. Any other argument is a suffix; a directory runs only when its path ends with one of them. `bun run test:plain` is `bun scripts/vet-all.ts --plain-tests`.

## Hooks

`bun install` sets `core.hooksPath` to `githooks` when the checkout is a git work tree.

`githooks/pre-commit` runs `scripts/pre-commit.ts` on the index:

- Staged `scripts/`, `githooks/`, root `package.json`, `tsconfig.json`, or `bunfig.toml` runs `bun run check:root`.
- A staged `package.json` or `bun.lock` runs `bun audit`.
- Each touched workspace is formatted on its staged formattable files, then runs that package's `lint` script, or `check` when that script runs oxlint.
- `rule-validator` and `stepdown-rule` then run on the staged source of every workspace whose own `vet` already runs those tools. Paths are package-relative. An empty list does not start a tool.

`packages/file-selector` is not in that static pair: its `vet` does not run those tools. `crap4ts` and `mutate4ts` run inside the package `vet` scripts on pre-push and in CI. The pre-commit hook does not start them, because crap4ts reads a coverage file and mutate4ts runs a mutation suite.

`githooks/pre-push` runs `bun run vet`.

## CI

`.github/workflows/ci.yml` runs on a push to `main` and on `workflow_dispatch`. It installs Bun 1.4.5 and runs `bun run vet`. The Version Packages pull request is pushed with `GITHUB_TOKEN`, which does not start workflows. Run this workflow manually on that branch before merging it. `release.yml` uses the same Bun and the same `bun run vet` before it drafts releases.

## Packages

- [`packages/crap4ts`](packages/crap4ts) — `@graffhyrum/crap4ts`. CRAP score calculator for TypeScript/JavaScript codebases.
- [`packages/deslop-please-ts`](packages/deslop-please-ts) — `deslop-please-ts`. An opinionated TypeScript architectural linter: deep modules, narrow interfaces.
- [`packages/mutate4ts`](packages/mutate4ts) — `mutate4ts`. Mutation testing for TypeScript.
- [`packages/rule-validator`](packages/rule-validator) — `@graff/rule-validator`. A CLI tool and library that scans TypeScript and JavaScript files for code-quality violations.
- [`packages/stepdown-rule`](packages/stepdown-rule) — `@stepdown/analyzer`. TypeScript AST analyzer that enforces the stepdown rule for function organization.
