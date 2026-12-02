# ts-quality

Private Bun workspace. The root package is `ts-quality` (`"private": true`, `"packageManager": "bun@1.4.5"`, `"type": "module"`). `workspaces` is `packages/*` and `templates/*`. `bunfig.toml` sets `linker = "isolated"`.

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

`bun run vet` runs `scripts/vet-all.ts` with no arguments.

The script reads `workspaces` from the root `package.json`. It keeps every matched directory whose own `package.json` defines a `vet` script, and sorts those paths. For each directory it starts a separate process with that directory as `cwd`: `bun run vet`, then each extra script named for that path in `EXTRA_GATES` (`scripts/lib/workspace.ts`). It logs `vet-all: <dir> <command> -> <exit>`. If any command exits non-zero, the process exits 1.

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

## Packages

- [`packages/crap4ts`](packages/crap4ts) — `@graffhyrum/crap4ts`. CRAP score calculator for TypeScript/JavaScript codebases.
- [`packages/deslop-please-ts`](packages/deslop-please-ts) — `deslop-please-ts`. An opinionated TypeScript architectural linter: deep modules, narrow interfaces.
- [`packages/mutate4ts`](packages/mutate4ts) — `mutate4ts`. Mutation testing for TypeScript.
- [`packages/rule-validator`](packages/rule-validator) — `@graff/rule-validator`. A CLI tool and library that scans TypeScript and JavaScript files for code-quality violations.
- [`packages/stepdown-rule`](packages/stepdown-rule) — `@stepdown/analyzer`. TypeScript AST analyzer that enforces the stepdown rule for function organization.
