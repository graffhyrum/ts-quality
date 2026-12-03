# ts-quality

ts-quality is a private Bun workspace for TypeScript quality tools and one project template. You use it when you want those packages in one checkout, with one lockfile and one gate.

The root package is `ts-quality`. `package.json` sets `"private": true`, `"packageManager": "bun@1.4.5"`, and `"type": "module"`. `workspaces` is `packages/*` and `templates/*`. `bunfig.toml` sets `linker = "isolated"`. Each package sees only the dependencies it declares.

From the repository root, install dependencies and run the gate:

```bash
bun install
bun run vet
```

You need Bun 1.4.5. `bun run vet` runs `scripts/vet-all.ts` with no arguments.

## How vet selects packages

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

`scripts/vet-all.ts` also accepts `--plain-tests` and directory suffixes. `--plain-tests` runs `bun test` in each selected directory instead of the gates above. An argument that does not start with `--` is a suffix. A directory runs only when its path ends with one of those suffixes. Any other argument that starts with `--` is ignored. If every argument is ignored, every directory runs. `bun run test:plain` is `bun scripts/vet-all.ts --plain-tests`.

The merge history and the other continuous integration (CI) gates are in [Migration notes](docs/MIGRATION.md).

## Packages

Each line names the directory, the package name, and what that package does:

- [`packages/crap4ts`](packages/crap4ts/README.md): `@graffhyrum/crap4ts` scores TypeScript and JavaScript with Change Risk Analysis and Predictions (CRAP).
- [`packages/deslop-please-ts`](packages/deslop-please-ts/README.md): `deslop-please-ts` lints TypeScript for deep modules and narrow interfaces.
- [`packages/file-selector`](packages/file-selector/README.md): `@graffhyrum/file-selector` lists staged git paths for a file-scoped quality gate.
- [`packages/mutate4ts`](packages/mutate4ts/README.md): `mutate4ts` runs mutation tests for TypeScript.
- [`packages/rule-validator`](packages/rule-validator/README.md): `@graff/rule-validator` checks TypeScript and JavaScript files against lint rules.
- [`packages/stepdown-rule`](packages/stepdown-rule/README.md): `@stepdown/analyzer` checks that callers sit above callees.
- [`templates/ts-template`](templates/ts-template/README.md): `ts-template` is a TypeScript project template whose gate prints nothing when it passes.
