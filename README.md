<div align="center">

```
████████╗████████╗ ██████╗ ██████╗ ███████╗███████╗████████╗    ██████╗ ██╗   ██╗███████╗████████╗███████╗
╚══██╔══╝╚══██╔══╝██╔═══██╗██╔══██╗██╔════╝██╔════╝╚══██╔══╝    ██╔═══██╗██║   ██║██╔════╝╚══██╔══╝██╔════╝
   ██║      ██║   ██║   ██║██████╔╝█████╗  ███████╗   ██║       ██║   ██║██║   ██║█████╗     ██║   ███████╗
   ██║      ██║   ██║   ██║██╔══██╗██╔══╝  ╚════██║   ██║       ██║   ██║██║   ██║██╔══╝     ██║   ╚════██║
   ██║      ██║   ╚██████╔╝██║  ██║███████╗███████║   ██║       ╚██████╔╝╚██████╔╝███████╗   ██║   ███████║
   ╚═╝      ╚═╝    ╚═════╝ ╚═╝  ╚═╝╚══════╝╚══════╝   ╚═╝        ╚═════╝  ╚═════╝ ╚══════╝   ╚═╝   ╚══════╝
```

[![CI](https://github.com/graffhyrum/ts-quality/actions/workflows/ci.yml/badge.svg)](https://github.com/graffhyrum/ts-quality/actions/workflows/ci.yml)
[![Bun 1.4.5](https://img.shields.io/badge/Bun-1.4.5-f9f1e1?logo=bun)](https://bun.sh)

**One checkout, one lockfile, one gate for a family of TypeScript quality tools.**

[Install](#installation) · [Quick start](#quick-start) · [Packages](#packages) · [The gate](#command-reference) · [FAQ](#faq)

</div>

## TL;DR

**The problem.** The quality tools here gate each other: `rule-validator`, `stepdown-rule`, `crap4ts`, and `mutate4ts` each use the others as dev tools, and `ts-template` consumes all four. As separate repositories that coupling was a cycle of GitHub-ref dev dependencies — a security fix in one tool could not pass `bun audit` until the others had released first.

**The solution.** A private Bun workspace. The tools link with `workspace:*`, so one lockfile and one `bun audit` cover the whole graph, and a fix lands in one change. One command, `bun run vet`, gates everything.

**Why use this workspace?**

| Feature | What you get |
| --- | --- |
| Single gate | `bun run vet` runs audit, root checks, per-package gates, plain tests, and a template smoke test |
| One dependency graph | `workspace:*` links plus one `bun.lock` — no cross-repo release cycle |
| Isolated linker | `bunfig.toml` sets `linker = "isolated"`; each package sees only what it declares |
| Staged-file hooks | `file-selector` feeds changed paths to a pre-commit quality gate |
| Fail-closed release | `release:plan` refuses a release unless version, tree, and gate checks pass |
| Real template | `templates/ts-template` is developed against the same tools it demonstrates |

## Quick example

From the repository root, with Bun 1.4.5 installed:

```bash
bun install                 # install every workspace dependency and set the git hooks
bun run vet                 # the full gate — audit, root checks, all packages, smoke test
bun run check:root          # just the root: format, lint, typecheck, script tests
bun run test:plain          # plain `bun test` in every workspace, sequentially
bun run fmt                 # format root scripts and package.json
bun run lint                # lint root scripts with oxlint
bun run typecheck           # typecheck root scripts
bun run smoke:export        # export the template into a fresh temp directory
```

A passing gate is quiet. A failing step prints `vet: <label>` and stops the run.

## Design philosophy

1. **One gate, no special cases.** `bun run vet` is the only command CI and release run. Whether you are on your laptop or in GitHub Actions, the same steps execute in the same order.
2. **Gates run where the code lives.** `vet-all.ts` starts each command inside the package directory instead of running one root `bun test`. Per-package coverage thresholds and test module caches stay separate.
3. **Isolation by default.** `linker = "isolated"` means a package cannot accidentally import a dependency it never declared. The graph you see in `package.json` is the graph that runs.
4. **Fail closed.** A non-zero exit stops the gate. `release:plan` checks ref, clean tree, pending changesets, and version history before it will produce a release manifest.
5. **The template is a consumer, not a demo.** `ts-template` depends on the workspace tools via `workspace:*`, so any breaking change is caught by the same gate.

## Comparison with alternatives

| Approach | How it handles shared tools | Trade-off vs this workspace |
| --- | --- | --- |
| Separate repos + GitHub refs | Each repo pins the others by git ref | A fix in one repo cannot pass `bun audit` until the others release; this workspace links locally with `workspace:*` |
| Generic npm/pnpm workspace | Shared install, but coordination left to you | This repo adds a single `vet.ts` plus `vet-all.ts` that runs each package's own gate and a template smoke test |
| Turborepo / Nx | Task graph with remote caching | This repo uses plain Bun scripts with no extra build-system dependency; every gate runs in full, with no cache to invalidate |
| One root `bun test` | All tests in one process | Here tests run per directory, keeping per-package coverage thresholds and module caches independent |

## Installation

You need [Bun](https://bun.sh) **1.4.5** — the `packageManager` field pins it.

```bash
git clone https://github.com/graffhyrum/ts-quality.git
cd ts-quality
bun install
```

`bun install` runs `scripts/install-hooks.ts` via `postinstall`. On a git work tree it sets `core.hooksPath` to `githooks`, which activates the pre-commit and pre-push hooks. If you cloned without a work tree, set it yourself:

```bash
git config core.hooksPath githooks
```

## Quick start

1. **Install** with `bun install` (above). Confirm `bun --version` reports 1.4.5.
2. **Run the gate** with `bun run vet`. A clean run prints step labels and exits 0.
3. **Pick a tool** from the [Packages](#packages) table and `cd` into its directory. All per-package commands assume the root `bun install` has already run.
4. **Make a change**, then run `bun run vet` from the root again — or let `githooks/pre-push` run it for you.
5. **Stage a partial change** if you only want to check some files: `githooks/pre-commit` reads the staged paths from `file-selector` and runs a file-scoped gate.
6. **Read [MIGRATION.md](docs/MIGRATION.md)** for why the tools were merged and how releases and tags work.

## Command reference

Root scripts, from `package.json`:

| Command | What it runs |
| --- | --- |
| `bun run vet` | `bun scripts/vet.ts` — the full gate |
| `bun run check:root` | `fmt:check`, `lint`, `typecheck`, `test:scripts` |
| `bun run test:plain` | `bun scripts/vet-all.ts --plain-tests` — plain tests in every workspace |
| `bun run fmt` | `bun fmt --no-script scripts package.json` |
| `bun run fmt:check` | `bun fmt --no-script --check scripts package.json` |
| `bun run lint` | `oxlint scripts` |
| `bun run typecheck` | `tsc --noEmit -p tsconfig.json` |
| `bun run test:scripts` | `bun test ./scripts` |
| `bun run smoke:export` | `bun scripts/smoke-export.ts` |
| `bun run release:plan` | `bun scripts/release-plan.ts` |
| `bun run changeset` | `changeset` |
| `bun run version-packages` | `changeset version && bun install` |
| `postinstall` (automatic) | `bun scripts/install-hooks.ts` — sets `core.hooksPath` on a git work tree |

## Configuration

**Workspace layout** (`package.json`):

```json
{
  "name": "ts-quality",
  "private": true,
  "type": "module",
  "workspaces": ["packages/*", "templates/*"],
  "packageManager": "bun@1.4.5"
}
```

**Isolated linker** (`bunfig.toml`):

```toml
[install]
linker = "isolated"
```

**Extra gates.** `scripts/vet-all.ts` reads `workspaces` from the root `package.json`, keeps every matched directory whose own `package.json` defines a `vet` script, sorts the paths, and starts a process in each. The first command is always `bun run vet`. `EXTRA_GATES` in `scripts/lib/workspace.ts` adds these after it:

| Directory | After `vet` |
| --- | --- |
| `packages/rule-validator` | `check` |
| `packages/stepdown-rule` | `lint` |
| `packages/crap4ts` | `fmt:check` |
| `packages/mutate4ts` | `fmt:check`, `build` |
| `templates/ts-template` | `build` |

`packages/deslop-please-ts` and `packages/file-selector` are absent from that table — only their `vet` script runs.

**Args to `vet-all.ts`.** A non-`--` argument is a suffix: a directory runs only when its path ends with one. Any other `--` argument is ignored; if all arguments are ignored, every directory runs. `--plain-tests` swaps the gates for a plain `bun test` in each directory.

## How the gate runs

`scripts/vet.ts` runs these steps in order, printing `vet: <label>` before each:

1. `bun audit`
2. `bun run check:root` — formatting, lint, typecheck, and `bun test ./scripts`
3. `scripts/vet-all.ts`
4. `scripts/vet-all.ts --plain-tests`
5. `scripts/smoke-export.ts` in a fresh temporary directory

A non-zero exit stops the gate. `vet-all.ts` logs `vet-all: <dir> <command> -> <exit>` and exits 1 if any command fails.

```text
bun run vet
   │
   ├─ bun audit ────────────────────────── whole workspace graph
   ├─ check:root ───────────────────────── fmt · lint · typecheck · script tests
   ├─ vet-all.ts ─────┬─ packages/crap4ts ───────── vet + fmt:check
   │                  ├─ packages/deslop-please-ts ─ vet
   │                  ├─ packages/file-selector ──── vet
   │                  ├─ packages/mutate4ts ──────── vet + fmt:check + build
   │                  ├─ packages/rule-validator ─── vet + check
   │                  ├─ packages/stepdown-rule ──── vet + lint
   │                  └─ templates/ts-template ───── vet + build
   ├─ vet-all.ts --plain-tests ─────────── plain `bun test` per workspace
   └─ smoke-export.ts ──────────────────── export + install + vet + build in a temp dir
```

## Hooks and CI

**`githooks/pre-commit`** runs `scripts/pre-commit.ts` on the staged paths from `file-selector`. An empty list exits 0.

- A staged `bun.lock` or any `package.json` runs `bun audit`.
- Staged `scripts/`, `githooks/`, root `package.json`, `tsconfig.json`, or `bunfig.toml` runs `bun run check:root`.
- Each touched workspace runs `bun fmt --no-script --check` on its staged formattable files, then its `lint` script (or `check` when that script contains `oxlint`).
- `rule-validator` and `stepdown-rule` then run on staged source files of `packages/crap4ts`, `packages/deslop-please-ts`, `packages/mutate4ts`, `packages/rule-validator`, `packages/stepdown-rule`, and `templates/ts-template`. An empty source list does not start those tools. `packages/file-selector` is not in that set.

**`githooks/pre-push`** runs `bun run vet`.

**CI.** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on a push to `main` and on `workflow_dispatch`. It installs Bun 1.4.5 and runs `bun run vet`. The Version Packages pull request is pushed with `GITHUB_TOKEN`, which does not start workflows — run CI on that branch with "Run workflow" before merging. [`release.yml`](.github/workflows/release.yml) installs the same Bun version and runs `bun run vet` before drafting a release.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `bun install` fails or `vet` behaves oddly | Check `bun --version`. The workspace pins 1.4.5; older/newer Bun can change lockfile and `bun fmt` behavior. |
| Hooks never run after install | `core.hooksPath` was not set. Run `git config core.hooksPath githooks` in the checkout. |
| `bun audit` fails with a network error | The first `vet` step and the pre-commit `bun.lock`/`package.json` path need network access. Connect and retry. |
| `vet-all.ts` skips a package you expected | It only selects directories whose `package.json` defines a `vet` script, and a positional suffix filters by directory path. |
| A workspace cannot import a dependency | `linker = "isolated"` hides undeclared dependencies. Add the dependency to that package's `package.json`, then `bun install`. |
| `vet` fails only in CI | CI runs from a clean checkout with `--frozen-lockfile`-equivalent install. Commit `bun.lock` and re-run `bun install` locally to refresh it. |

## Limitations

- **Private root only.** The root package is `private: true`; the six tool packages publish to npm under `@graffhyrum`. Release-asset URLs remain an install option — see [Distribution](docs/MIGRATION.md#distribution).
- **Bun-only.** The pins, `bunfig.toml`, `bun fmt`, and `bun test` assume Bun 1.4.5. Node/npm alone will not run the gate.
- **No task cache.** There is no Turborepo/Nx layer, so every `vet` run executes all steps in full.
- **Network-dependent audit.** `bun audit` cannot run offline.
- **Hooks need a work tree.** `postinstall` only sets `core.hooksPath` when the checkout is a git work tree.

## FAQ

**Do I need to run `bun install` in each package?** No. Run it once at the root. Workspaces share one lockfile.

**What is the fastest way to check just my change?** Stage the files and commit — `githooks/pre-commit` runs a file-scoped gate. For the full check, `bun run vet`.

**Why does a passing gate print so little?** A passing step is quiet; `vet.ts` prints `vet: <label>` before each step. `deslop-please-ts` prints nothing at all on a clean run.

**Can I run only one package's gate?** Yes. `cd` into that directory and run its `vet` script, or run `bun scripts/vet-all.ts packages/<name>` from the root (the argument is a path suffix).

**What is `--plain-tests` for?** `bun run test:plain` runs plain `bun test` in each workspace sequentially, which catches cross-file mock leaks that a coverage-instrumented run can hide.

**Where did the original repositories go?** They were merged into this checkout with history preserved. See [MIGRATION.md](docs/MIGRATION.md).

**How do releases work?** Changesets owns versions; `release:plan` fail-checks a release; `release.yml` drafts releases with asset checksums. Details are in [MIGRATION.md](docs/MIGRATION.md#versions-and-tags).

## About Contributions

Issues and pull requests are welcome.

## Packages

Each line names the directory, the package name, and what the package does:

| Directory | Package | What it does |
| --- | --- | --- |
| [`packages/crap4ts`](packages/crap4ts/README.md) | `@graffhyrum/crap4ts` | Scores TypeScript and JavaScript functions with Change Risk Analysis and Predictions (CRAP). |
| [`packages/deslop-please-ts`](packages/deslop-please-ts/README.md) | `@graffhyrum/deslop-please-ts` | Lints TypeScript for deep modules and narrow interfaces. |
| [`packages/file-selector`](packages/file-selector/README.md) | `@graffhyrum/file-selector` | Lists staged git paths for a file-scoped quality gate. |
| [`packages/mutate4ts`](packages/mutate4ts/README.md) | `@graffhyrum/mutate4ts` | Runs mutation tests for TypeScript. |
| [`packages/rule-validator`](packages/rule-validator/README.md) | `@graffhyrum/rule-validator` | Checks TypeScript and JavaScript files against lint rules. |
| [`packages/stepdown-rule`](packages/stepdown-rule/README.md) | `@graffhyrum/stepdown-rule` | Checks that callers sit above callees. |
| [`templates/ts-template`](templates/ts-template/README.md) | `ts-template` | TypeScript project template whose gate prints nothing when it passes. |

## Publishing to npm

The six tool packages publish to the public npm registry under `@graffhyrum`. Each manifest sets `publishConfig` to `https://registry.npmjs.org` with public access. The root package stays private. `ts-template` stays private because it is exported as a GitHub project template.

`bun run check:npm` packs every tool package and checks the tarball name, version, publish settings, README, LICENSE, and entry files. Run it after `bun run vet` has built the packages. The CLI bins run on Bun, so npm users need Bun installed.

`publish:npm` runs `changeset publish`. The Publish to npm workflow starts that command only on `workflow_dispatch`, after a maintainer starts it. It needs an `NPM_TOKEN` repository secret. It runs `bun run vet` and `check:npm` first. Nothing publishes on a push or a tag.

## License

The workspace root is private. Each tool package is MIT licensed and declares that license in its `package.json` — see the package READMEs.
