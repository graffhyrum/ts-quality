# ts-quality

ts-quality is a private Bun workspace for TypeScript quality tools and one project template. You use it when you want those packages in one checkout, with one lockfile and one gate.

The root package is `ts-quality`. `package.json` sets `"private": true`, `"packageManager": "bun@1.4.5"`, and `"type": "module"`. `workspaces` is `packages/*` and `templates/*`. `bunfig.toml` sets `linker = "isolated"`. Each package sees only the dependencies it declares.

From the repository root, install dependencies and run the gate:

```bash
bun install
bun run vet
```

You need Bun 1.4.5. `bun install` runs `scripts/install-hooks.ts`, which sets `core.hooksPath` to `githooks` when the checkout is a git work tree. `bun run vet` runs `scripts/vet.ts`.

## How vet runs

`scripts/vet.ts` runs these steps in order:

1. `bun audit`
2. `bun run check:root`, which checks formatting, lints, typechecks, and runs `bun test ./scripts`
3. `scripts/vet-all.ts`
4. `scripts/vet-all.ts --plain-tests`
5. `scripts/smoke-export.ts` in a fresh temporary directory

It prints `vet: <label>` before each step. A non-zero exit stops the gate.

`scripts/vet-all.ts` reads `workspaces` from the root `package.json`. It keeps every matched directory whose own `package.json` defines a `vet` script. It sorts those paths. For each directory it starts a process in that directory.

The first command is `bun run vet`. It then runs each extra script named for that path in `EXTRA_GATES` in `scripts/lib/workspace.ts`. The log line is `vet-all: <dir> <command> -> <exit>`. If any command exits non-zero, the process exits 1.

`EXTRA_GATES` adds these scripts after `vet`:

| Directory | After `vet` |
| --- | --- |
| `packages/rule-validator` | `check` |
| `packages/stepdown-rule` | `lint`, `compile:release` |
| `packages/crap4ts` | `fmt:check` |
| `packages/mutate4ts` | `fmt:check`, `build` |
| `templates/ts-template` | `build` |

`packages/deslop-please-ts` and `packages/file-selector` are absent from that table. Only their `vet` script runs.

`--plain-tests` runs `bun test` in each selected directory instead of the gates above. An argument that does not start with `--` is a suffix. A directory runs only when its path ends with one of those suffixes. Any other argument that starts with `--` is ignored. If every argument is ignored, every directory runs. `bun run test:plain` is `bun scripts/vet-all.ts --plain-tests`.

## Hooks

`githooks/pre-commit` runs `scripts/pre-commit.ts` on the staged paths from `file-selector`. An empty list exits 0. The hook does this:

- A staged `bun.lock`, or any `package.json`, runs `bun audit`.
- Staged `scripts/`, `githooks/`, root `package.json`, `tsconfig.json`, or `bunfig.toml` runs `bun run check:root`.
- Each touched workspace runs `bun fmt --no-script --check` on its staged formattable files, then that package's `lint` script, or `check` when that script contains `oxlint`.
- `rule-validator` and `stepdown-rule` then run on the staged source files of `packages/crap4ts`, `packages/deslop-please-ts`, `packages/mutate4ts`, `packages/rule-validator`, `packages/stepdown-rule`, and `templates/ts-template`. An empty source list does not start those tools. `packages/file-selector` is not in that set.

`githooks/pre-push` runs `bun run vet`.

## Continuous integration

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on a push to `main` and on `workflow_dispatch`. It installs Bun 1.4.5 and runs `bun run vet`. The comment in that file says a Version Packages pull request is pushed with `GITHUB_TOKEN`, which does not start workflows, so you run this workflow on that branch before you merge it. [`release.yml`](.github/workflows/release.yml) installs the same Bun version and runs `bun run vet` before it drafts a release.

How the packages were merged is in [Migration notes](docs/MIGRATION.md).

## Packages

Each line names the directory, the package name, and what that package does:

- [`packages/crap4ts`](packages/crap4ts/README.md): `@graffhyrum/crap4ts` scores TypeScript and JavaScript with Change Risk Analysis and Predictions (CRAP).
- [`packages/deslop-please-ts`](packages/deslop-please-ts/README.md): `deslop-please-ts` lints TypeScript for deep modules and narrow interfaces.
- [`packages/file-selector`](packages/file-selector/README.md): `@graffhyrum/file-selector` lists staged git paths for a file-scoped quality gate.
- [`packages/mutate4ts`](packages/mutate4ts/README.md): `mutate4ts` runs mutation tests for TypeScript.
- [`packages/rule-validator`](packages/rule-validator/README.md): `@graff/rule-validator` checks TypeScript and JavaScript files against lint rules.
- [`packages/stepdown-rule`](packages/stepdown-rule/README.md): `@stepdown/analyzer` checks that callers sit above callees.
- [`templates/ts-template`](templates/ts-template/README.md): `ts-template` is a TypeScript project template whose gate prints nothing when it passes.

[![CI](https://github.com/graffhyrum/ts-quality/actions/workflows/ci.yml/badge.svg)](https://github.com/graffhyrum/ts-quality/actions/workflows/ci.yml)
