<div align="center">

```
████████╗████████╗███████╗███╗   ███╗███████╗████████╗███████╗    ██████╗ █████╗ ███████╗████████╗███████╗
╚══██╔══╝╚══██╔══╝██╔════╝████╗ ████║██╔════╝╚══██╔══╝██╔════╝    ██╔═══██╗██╔══██╗██╔════╝╚══██╔══╝██╔════╝
   ██║      ██║   █████╗  ██╔████╔██║█████╗     ██║   █████╗     ██║   ██║██████╔╝█████╗     ██║   █████╗
   ██║      ██║   ██╔══╝  ██║╚██╔╝██║██╔══╝     ██║   ██╔══╝     ██║   ██║██╔══██╗██╔══╝     ██║   ██╔══╝
   ██║      ██║   ███████╗██║ ╚═╝ ██║███████╗   ██║   ███████╗   ╚██████╔╝██║  ██║███████╗   ██║   ███████╗
   ╚═╝      ╚═╝   ╚══════╝╚═╝     ╚═╝╚══════╝   ╚═╝   ╚══════╝    ╚═════╝ ╚═╝  ╚═╝╚══════╝   ╚═╝   ╚══════╝
```

[![Bun 1.4.5](https://img.shields.io/badge/Bun-1.4.5-f9f1e1?logo=bun)](https://bun.sh)
![Private](https://img.shields.io/badge/private-workspace-lightgrey)

**A TypeScript project template with a parallel quality gate that shows live progress and goes quiet on request.**

[Quick example](#run-the-sample) · [The gate](#run-the-gate) · [Commands](#commands) · [Export](#changesets-and-export) · [FAQ](#faq)

</div>

## TL;DR

**The problem.** Starting a TypeScript project means rebuilding the same quality setup: formatting, linting, typechecking, coverage thresholds, and a gate that ties them together. Doing it by hand is easy to get subtly wrong.

**The solution.** `ts-template` is a working Bun/TypeScript app with all of that wired in. Its dev dependencies are the four workspace tools, linked with `workspace:*` so the template is developed against the same code it demonstrates.

**Why use ts-template?**

| Feature                | What you get                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Parallel gate          | `bun run vet` shows live step progress; `--quiet` is silent on pass                          |
| Ten gated checks       | Format, audit, typecheck, lint, rule-validator, stepdown, test, coverage, crap4ts, mutate4ts |
| Strict coverage        | 100% function and line coverage for the files the gate covers                                |
| Workspace-linked tools | The four quality tools resolve via `workspace:*` in this checkout                            |
| Exportable             | `scripts/export-template.ts` rewrites `workspace:*` specifiers from a JSON map               |
| Real app               | A small multi-tenant todo server with `PORT` and `NODE_ENV` configuration                    |

## Quick example

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root:

```bash
bun run start                        # start the sample server
bun run dev                          # watch mode
bun run build                        # write ./dist
bun run vet                          # the full gate — live progress
bun run vet --quiet                  # silent on pass, output only on failure
bun run typecheck                    # bun check
bun run lint                         # bun lint --type-aware
bun run test:coverage                # 100% function + line coverage gate
```

## Design philosophy

1. **Show progress, allow silence.** Independent checks run in parallel with live step progress; `--quiet` restores silent-on-pass output for CI and focused work.
2. **Fail with context.** A failure prints `vet: step "<label>" failed`, the step's output, and exits with that step's code.
3. **The template eats its own dog food.** It depends on `rule-validator`, `stepdown-rule`, `crap4ts`, and `mutate4ts` via `workspace:*`, so a breaking change in any tool fails this template's gate.
4. **Coverage is a threshold, not a suggestion.** `scripts/coverage-threshold.ts` requires 100% function and line coverage for the files it gates.
5. **No hidden hooks.** There is no `prepare` script and no `.husky` directory; you run `bun run vet` yourself before you commit.

## Comparison with alternatives

| Starting point                             | What it gives you                | Trade-off vs ts-template                                                               |
| ------------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------- |
| Bare `bun init`                            | A minimal project                | No gate, no coverage threshold, no linked quality tools                                |
| General scaffolding (e.g. a framework CLI) | A large app skeleton             | More surface than a template whose job is to demonstrate a gate                        |
| A CI-only quality setup                    | Checks in the cloud              | Does not run locally with the same steps; this template runs the same `vet` everywhere |
| `ts-template`                              | Small app + ten-check local gate | Opinionated and Bun-only; not a production app framework                               |

## Installation

From the `ts-quality` repository root:

```bash
bun install
cd templates/ts-template
```

`package.json` sets `"packageManager": "bun@1.4.5"` and `"private": true`. Outside the workspace, use `scripts/export-template.ts` (below) to produce a copy with resolvable dependency versions.

## Quick start

1. `bun install` at the repository root.
2. `bun run start` from this directory. It prints `Todo app listening on http://localhost:` and the port.
3. Open `/` — the page title is `Multi-tenant Todo`. `config.ts` reads `PORT` with `@arkenv/core` (default 3000) and `NODE_ENV` (default `development`).
4. Run `bun run vet`. A clean run prints nothing and exits 0.
5. Edit a file, run `bun run vet` again, and read the step label when it fails.
6. Use `bun run dev` for watch mode during development.

## Run the gate

```bash
bun run vet
```

`scripts/vet.ts` parallelizes independent checks and shows live step progress with elapsed time (in-place TTY updates, or append-only lines in non-TTY/CI environments). Pass `--quiet` or `-q` to preserve quiet mode (silent on pass, captured output on failure). A failing step prints `vet: step "<label>" failed` and the step's output, then exits with that step's code.

- **Concurrent phase**: `fmt`, `audit`, `typecheck`, `lint`, `rule-validator`, `stepdown`, and `test` run in parallel; `coverage-threshold` and `crap4ts` run in parallel as soon as `test` finishes.
- **Exclusive phase**: `mutate4ts` runs alone after all concurrent checks pass so in-place mutations to `src/store.ts` cannot race with other tools.

| Step               | Script                          |
| ------------------ | ------------------------------- |
| fmt                | `bun run fmt:check`             |
| audit              | `bun audit`                     |
| typecheck          | `bun run typecheck`             |
| lint               | `bun run lint`                  |
| rule-validator     | `bun run rule-validator`        |
| stepdown           | `bun run stepdown`              |
| test               | `bun run test:coverage`         |
| coverage-threshold | `scripts/coverage-threshold.ts` |
| crap4ts            | `bun run crap4ts`               |
| mutate4ts          | `bun run mutate4ts`             |

`bun audit` needs network access. `bun run fmt` writes formatting; `bun run lint:fix` writes lint fixes. `fmt:check` is `bun fmt --no-script --check`, `typecheck` is `bun check`, `lint` is `bun lint --type-aware`, and `test:coverage` is `scripts/coverage-threshold.ts`, which requires 100% function and line coverage for the files it gates. The version of each workspace package is that package's `version` field.

```text
bun run vet
   ├─ concurrent: fmt | audit | typecheck | lint | rule-validator | stepdown | test
   ├─ after test: coverage-threshold | crap4ts
   └─ exclusive: mutate4ts
              │
   live progress | --quiet: silent on pass | label + output + code on fail
```

## Commands

| Command                  | Script                                                |
| ------------------------ | ----------------------------------------------------- |
| `bun run dev`            | `bun --watch src/index.ts`                            |
| `bun run build`          | `bun build src/index.ts --target bun --outdir ./dist` |
| `bun run start`          | `bun src/index.ts`                                    |
| `bun run test`           | `bun test`                                            |
| `bun run test:coverage`  | `bun scripts/coverage-threshold.ts`                   |
| `bun run typecheck`      | `bun check`                                           |
| `bun run lint`           | `bun lint --type-aware`                               |
| `bun run lint:fix`       | `bun lint --fix --type-aware`                         |
| `bun run fmt`            | `bun fmt --no-script`                                 |
| `bun run fmt:check`      | `bun fmt --no-script --check`                         |
| `bun run vet`            | `bun scripts/vet.ts`                                  |
| `bun run mutate4ts`      | `mutate4ts src/store.ts`                              |
| `bun run mutate4ts:scan` | `mutate4ts --scan src/store.ts`                       |

The same rules for agents are in [AGENTS.md](AGENTS.md).

## Configuration

`config.ts` reads environment values with `@arkenv/core`:

| Variable   | Default       | Used for                        |
| ---------- | ------------- | ------------------------------- |
| `PORT`     | `3000`        | HTTP port for the sample server |
| `NODE_ENV` | `development` | Runtime environment             |

There is no separate lint config file in this template; the gate is the set of scripts above. The four workspace dev dependencies use `workspace:*`:

```json
{
  "devDependencies": {
    "@graffhyrum/rule-validator": "workspace:*",
    "@graffhyrum/stepdown-rule": "workspace:*",
    "@graffhyrum/crap4ts": "workspace:*",
    "@graffhyrum/mutate4ts": "workspace:*"
  }
}
```

## Changesets and export

`@changesets/cli` is a dev dependency. `bun changeset` runs that package's binary — it is not a script in `package.json`. `version-packages` is `changeset version` and `release` is `changeset publish`. This package is private, so you can leave those commands unused.

To copy the template out of the workspace, run from the repository root:

```bash
bun scripts/export-template.ts
```

It copies the committed template into an empty directory and replaces each `workspace:` specifier from a JSON map. It refuses a specifier the map does not name. The export steps are in [Migration notes](../../docs/MIGRATION.md).

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) in this template runs `bun install --frozen-lockfile` and `bun run vet` on a pull request and on a push to `main`. In the `ts-quality` checkout, GitHub Actions runs [the repository root workflow](../../.github/workflows/ci.yml). The comment in the root file says package `.github` workflows are imported history and never execute in this repository.

## Troubleshooting

| Symptom                            | Fix                                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `vet` fails at `audit`             | `bun audit` needs network access; connect and rerun.                                                                      |
| `vet` fails with no visible reason | Look for `vet: step "<label>" failed` — the label names the step whose output follows.                                    |
| `test:coverage` fails              | The threshold is 100% function and line coverage for gated files; add tests, or check which files the script includes.    |
| `bun run start` port conflict      | Set `PORT` to a free port; it defaults to 3000.                                                                           |
| Exported copy fails to install     | `export-template.ts` only rewrites `workspace:` specifiers present in its JSON map; add the missing specifier to the map. |
| Hooks do not run after export      | The template has no `prepare` script and no `.husky` — run `bun run vet` yourself before committing.                      |

## Limitations

- Private to this workspace; use the export script to create a standalone copy.
- Bun-only: `bun check`, `bun lint`, `bun fmt`, and `bun test` assume Bun 1.4.5.
- `bun audit` cannot run offline.
- The sample is a small demo app, not a production framework.
- Package `.github` workflows are imported history and do not execute in this checkout; the root workflow is the one that runs.
- No automatic commit hooks are installed in the template.

## FAQ

**Why does `vet` show progress?** Independent checks run in parallel with live progress; `bun run vet --quiet` gives silent-on-pass output. A failure prints `vet: step "<label>" failed` and the step's output.

**What does the gate check?** Ten checks: fmt, audit, typecheck, lint, rule-validator, stepdown, test, coverage-threshold, crap4ts, and mutate4ts.

**How strict is coverage?** 100% function coverage and 100% line coverage for the files `scripts/coverage-threshold.ts` gates.

**Can I use this outside the workspace?** Yes. Run `bun scripts/export-template.ts` from the repository root to produce a copy with resolvable dependency versions.

**What config does the app read?** `PORT` (default 3000) and `NODE_ENV` (default `development`), both via `@arkenv/core` in `config.ts`.

**Are changesets used?** They are configured but the package is private; `bun changeset` is available and `version-packages` / `release` can stay unused.

**Which CI workflow runs here?** The root workflow. The template's own `.github/workflows/ci.yml` is imported history and never executes in this repository.

## About Contributions

Issues and pull requests are welcome.
