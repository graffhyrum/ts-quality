# mutate4ts

`mutate4ts` changes a TypeScript file, runs your tests against each change, and reports which changes survived. You use it when a passing suite still misses a fault you can name.

The command-line interface (CLI) is `mutate4ts` (`src/index.ts`). The package is private. `package.json` sets `"packageManager": "bun@1.4.5"`.

## Run a scan

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root, list mutation sites without running tests:

```bash
bun src/index.ts --help
bun src/index.ts --scan src/exit-code.ts
```

`--help` exits 0. `--scan` on `src/exit-code.ts` exits 0. It prints `Found N mutation sites:` and then one line per site. The line has the path, line, column, and the replacement. That 0 means the site list was printed.

Omit `--scan` and pass a source file when you want the tests to run. `--help` shows that positional argument. `--test-command` replaces the default `bun test`. `--lines` limits the run to those line numbers. `--timeout-factor` multiplies the baseline duration. The default factor is 2. `--verbose` prints more of the run.

## What a mutation changes

The operators live under `src/mutations/`:

- `binary.ts` swaps `+` and `-`, `*` and `/`, `&&` and `||`, `==` and `!=`, `===` and `!==`, `>` and `>=`, and `<` and `<=`. A `+` with a string or template operand is skipped.
- `unary.ts` removes a prefix `!` or a prefix `-`.
- `literal.ts` swaps `true` and `false`, and swaps the numeric literals `0` and `1`.
- `null-return.ts` replaces a return value, a variable initializer, or an assignment's right-hand side with `null`.

## Exit codes

`src/exit-code.ts` maps each mutation result when no baseline file is present. A killed mutation and a timed-out mutation map to 0. A survivor maps to 1. A fatal error before any result maps to 2. An errored mutation maps to 3. A failed restore maps to 4. An interrupt maps to 130. When one run has several of those results, and no baseline file is present, the process exits with the highest of those codes. A timed-out mutation counts as killed in the score printed by `src/report.ts`.

The CLI reads `.quality/mutate4ts-baseline.json` unless you pass `--baseline`. A missing file leaves the codes above in place. When the file exists, a survivor count at or under the stored count for that file does not fail the run. `computeProcessExit` in `src/file-contract/quality-report.ts` returns 0 for that case. An errored mutation still exits 3. A count above the stored count exits at least 1.

`--help` and a successful `--scan` exit 0 without that score. The reasons for the codes are in [the mutation exit-code decision](docs/adr/0001-mutation-exit-codes.md).

## Develop

`bun run vet` runs `scripts/vet.ts` in this order: `fmt`, `audit`, `typecheck`, `lint`, `rule-validator`, `stepdown`, `crap4ts`, and `test:coverage`. `fmt` writes formatting. `audit` runs `bun audit`, so the gate needs network access. A passing step prints nothing.
