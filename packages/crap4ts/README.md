<div align="center">

```
   ██████╗ ██████╗ ██████╗ ██████╗   █████╗ ██████╗ ███╗   ███╗███████╗████████╗
  ██╔════╝██╔═══██╗██╔══██╗██╔══██╗ ██╔══██╗██╔══██╗████╗ ████║██╔════╝╚══██╔══╝
  ██║     ██║   ██║██████╔╝██████╔╝ ███████║██████╔╝██╔████╔██║█████╗     ██║
  ██║     ██║   ██║██╔══██╗██╔══██╗ ██╔══██║██╔══██╗██║╚██╔╝██║██╔══╝     ██║
  ╚██████╗╚██████╔╝██║  ██║██║  ██║ ██║  ██║██████╔╝██║ ╚═╝ ██║███████╗   ██║
   ╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═╝  ╚═╝╚═════╝ ╚═╝     ╚═╝╚══════╝   ╚═╝ 4TS
```

[![Bun 1.4.5](https://img.shields.io/badge/Bun-1.4.5-f9f1e1?logo=bun)](https://bun.sh)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**One number per function: complexity and coverage, combined into a CRAP score you can gate on.**

[Quick example](#quick-example) · [How scoring works](#how-scoring-works) · [Flags](#command-reference) · [Exit codes](#exit-codes) · [FAQ](#faq)

</div>

## TL;DR

**The problem.** Coverage alone tells you which lines ran, not which functions are risky. Complexity alone tells you which functions are hard, not which ones are untested. A function can be "covered" and still be a maintenance hazard.

**The solution.** `crap4ts` computes the Change Risk Analysis and Predictions (CRAP) score for each function from its cyclomatic complexity and its test coverage, then flags functions above a threshold and can fail a build on the result.

**Why use crap4ts?**

| Feature                | What you get                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------- |
| One score per function | `complexity² × (1 − coverage)³ + complexity`                                          |
| Three coverage formats | `istanbul`, `lcov`, and `v8`, with auto-detect by default                             |
| Three output formats   | `table`, `json`, and `html`, plus a shared quality-report JSON                        |
| Baseline support       | Seed, update, and read a `.quality/crap4ts-baseline.json` to gate on regressions only |
| File-scoped input      | `--files`, `--files-from -`, and `--renames-from` for hooks and staged paths          |
| Project threshold      | Fail on the percentage of crappy functions, not just on any single one                |

## Quick example

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root:

```bash
bun src/index.ts --version
bun src/index.ts --help
bun run score
```

`--version` prints the `version` field from `package.json`; `--help` exits 0.

`bun run score` runs:

```bash
bun src/index.ts -c coverage/lcov.info -f lcov --exclude "**/*.test.ts" --quiet
```

It reads `coverage/lcov.info`, scores the source files, and lists crappy functions. A missing coverage file exits 2 and prints the path it could not read. To see every scored function, add `--all`:

```bash
bun src/index.ts -c coverage/lcov.info -f lcov --all
```

## How scoring works

`computeCrapScore` in `src/crap/score.ts` computes:

```text
score = complexity² × (1 − coverage)³ + complexity
```

Missing coverage counts as 0. A function is crappy when its score is **greater than or equal to** the threshold. The default threshold is 30.

| Complexity | Coverage | Score |
| ---------- | -------- | ----- |
| 10         | 0        | 110   |
| 10         | 1        | 10    |

Those two cases are tests in `src/crap/score.test.ts`. The cubic coverage term means low coverage dominates the score; the squared complexity term means a large complex function stays expensive even at full coverage.

```text
coverage/lcov.info ──► parse (lcov | istanbul | v8)
                              │
source globs ──► TS/JS parse ──┼──► compute CRAP per function
   (--include / --exclude)     │            │
                              │            ├─ --threshold → flag crappy functions
   --files / --files-from ─────┘            ├─ --project-threshold → flag the project
                                            └─ --baseline → suppress known violations
                                                     │
                                          table | json | html | --report json
```

## Comparison with alternatives

| Tool                                                         | What it measures                       | Trade-off vs crap4ts                                                                                   |
| ------------------------------------------------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Coverage report alone (`bun test --coverage`)                | Percentage of lines/functions executed | Says nothing about complexity; a simple and a branching function with the same coverage look identical |
| Complexity linter (e.g. a cyclomatic-complexity ESLint rule) | Complexity only                        | Says nothing about whether the complex function is tested                                              |
| `radon` (Python)                                             | CRAP score for Python code             | Same formula family, but targets Python; crap4ts reads TypeScript/JavaScript coverage formats directly |
| `crap4ts`                                                    | Complexity × coverage, per function    | Built for TS/JS, with baseline and file-list inputs so it can run in a staged-file hook                |

## Installation

From the `ts-quality` repository root:

```bash
bun install
cd packages/crap4ts
```

`crap4ts` is `@graffhyrum/crap4ts` and its `bin` is `src/index.ts`. In this workspace it is linked via `workspace:*`; outside the workspace, tools install by [release-asset URL](../../docs/MIGRATION.md#distribution).

## Quick start

1. Generate a coverage file with your test runner. `--init` detects a supported runner (it names Bun) and configures the coverage output; it exits 1 when it finds none.
2. Run a scan: `bun src/index.ts -c coverage/lcov.info -f lcov --exclude "**/*.test.ts"`.
3. Inspect the table; use `--all` to list every function, `--sort` to change the order.
4. Add `--project-threshold 20` if you want the project flagged only when at least 20% of functions are crappy.
5. Run `bun run score` in CI or in your `vet` gate. Exit 0 means the project is not flagged; 1 means it is.

## Command reference

`bun src/index.ts --help` lists every flag:

| Flag                       | Meaning                                                           |
| -------------------------- | ----------------------------------------------------------------- |
| `-c, --coverage <path>`    | Coverage file (default `./coverage/coverage-final.json`)          |
| `-f, --format <format>`    | `istanbul` \| `lcov` \| `v8` (default: auto-detect)               |
| `-t, --threshold <number>` | CRAP score threshold (default 30)                                 |
| `--project-threshold <n>`  | % of crappy methods that flags the project (default 0)            |
| `-o, --output <format>`    | `table` \| `json` \| `html` (default `table`)                     |
| `--output-file <path>`     | Write the report to a file                                        |
| `--sort <field>`           | `score` \| `name` \| `complexity` \| `coverage` (default `score`) |
| `--all`                    | Show all functions, not just problematic ones                     |
| `--only-crappy`            | Deprecated; crappy-only is now the default                        |
| `--include <glob>`         | Source file glob (default `**/*.{ts,tsx,js,jsx}`)                 |
| `--exclude <glob>`         | Exclusion glob (default `**/node_modules/**`)                     |
| `--files <path>`           | Repeatable literal path to analyze (not glob-expanded)            |
| `--files-from <path>`      | Path list file, or `-` for stdin                                  |
| `--renames-from <path>`    | Rename map file (`from<TAB>to` lines), or `-` for stdin           |
| `--report json`            | Emit the shared quality-report JSON on stdout                     |
| `--baseline <path>`        | Baseline file (default `.quality/crap4ts-baseline.json`)          |
| `--update-baseline`        | Shrink baseline counts for selected files after a pass            |
| `--seed`                   | Write a new baseline from a full scan (counts > 0 only)           |
| `--no-gitignore`           | Do not exclude gitignored files                                   |
| `-q, --quiet`              | Suppress output on success                                        |
| `--init`                   | Detect test runner and configure coverage output                  |
| `-h, --help`               | Show help                                                         |
| `--version`                | Show version                                                      |

## Project threshold

`--project-threshold` is the percent of crappy functions that flags the project. One crappy function among ten is 10%. With the default of 0 and no baseline, that 10% flags the project; a threshold of 20 does not. `summarize` makes the decision.

## Configuration

There is no config file; flags are the interface. A typical gate, from `package.json`:

```json
{
  "score": "bun src/index.ts -c coverage/lcov.info -f lcov --exclude \"**/*.test.ts\" --quiet"
}
```

For baseline-gated builds, run `--seed` once from a full scan, then pass `--baseline` (the default path) on later runs. `--update-baseline` shrinks stored counts for files that pass.

## Exit codes

With no baseline, exit 0 means the project is not flagged and exit 1 means it is flagged. A usage error exits 2. A missing coverage file also exits 2 and prints the path. `--help` and `--version` exit 0.

## Develop

`bun run vet` runs `scripts/vet.ts` in this order: `lint`, `fmt`, `check`, `rule-validator`, `stepdown-rule`, `fmt`, and `gate`. `gate` runs `bun test --coverage --only-failures`, then `bun run score`. Contributor notes are in [AGENTS.md](AGENTS.md). The license in `package.json` is MIT; the text is [LICENSE](LICENSE).

## Troubleshooting

| Symptom                                   | Fix                                                                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| "Could not read coverage file" and exit 2 | Generate coverage first, or pass the correct path with `-c`. The default is `./coverage/coverage-final.json`.         |
| Every function shows coverage 0           | The `-f` format does not match the file. Try auto-detect (omit `-f`), or pass `istanbul`, `lcov`, or `v8` explicitly. |
| Test files appear in the report           | Add `--exclude "**/*.test.ts"` (as `bun run score` does), or narrow `--include`.                                      |
| The project fails on one crappy function  | Set `--project-threshold` to a percentage you accept, or seed a baseline with `--seed`.                               |
| `--init` exits 1                          | It found no supported test runner; generate coverage with your runner manually.                                       |

## Limitations

- Only TypeScript and JavaScript sources (`--include` defaults to `**/*.{ts,tsx,js,jsx}`).
- Coverage must already exist; `crap4ts` does not run your tests.
- The score is a heuristic, not a defect predictor — use it to focus attention, not as proof of quality.
- `--only-crappy` is deprecated; crappy-only output is the default.

## FAQ

**What counts as "crappy"?** A score at or above the threshold. The default threshold is 30; change it with `-t`.

**Why does coverage 1 still give a score of 10 for complexity 10?** The formula adds `complexity` outside the coverage term, so a complex function retains a baseline score even when fully tested.

**Can I gate on regressions instead of absolute scores?** Yes. Seed a baseline with `--seed`, then run with `--baseline`; `--update-baseline` shrinks counts for files that now pass.

**How do I use it in a pre-commit hook?** Feed staged paths with `--files-from -` and a rename map with `--renames-from` — that is the input contract used by the workspace hook.

**Which output should CI use?** `--report json` emits the shared quality-report JSON. `--output json` writes the score report; `--output html` with `--output-file` writes an HTML report.

## About Contributions

Issues and pull requests are welcome.

## License

[MIT](LICENSE)
