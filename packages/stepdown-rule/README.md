# stepdown-rule

`@stepdown/analyzer` checks a TypeScript file and can reorder it. You use it when callers should appear above the functions they call.

The package description calls it a TypeScript abstract syntax tree (AST) analyzer for the stepdown rule. Two rules are registered in `src/register-default-rules.ts`. `stepdown` reports a top-level caller whose callee is declared on an earlier line (`src/stepdown-violation-detector.ts`). `nested` reports a nested function that appears before other logic in a body (`src/nested-violation-detector.ts`). The command-line interface (CLI) is `stepdown-rule` (`src/cli.ts`). The package is private. The license in `package.json` is MIT.

## Run it on a fixture

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root, analyze a fixture that already follows the rule:

```bash
bun run dev -- --help
bun run dev -- fixtures/clean.ts
```

`bun run dev` is `bun run src/cli.ts`. `--help` exits 0 and lists `analyze`, `fix`, `doctor`, `agents`, and `help`. `analyze` is the default command. `fixtures/clean.ts` prints `✓ 1 file analyzed, no violations` and exits 0.

`fixtures/stepdown-violation.ts` is the matching file with callers below callees. That run exits 1.

`fix` rewrites only files that have violations. Do not point it at a fixture you need to keep. `--dry-run` previews the rewrite. The command help is `bun run dev -- help fix`.

When you omit patterns, the argument text says discovery uses `src/**/*.ts`. `--rules` accepts `stepdown`, `nested`, or both. `--json` is an alias for `--format json`. `-v` or `--verbose` includes circular-dependency warnings in the text report.

## Agents

`agents` prints a JSON envelope on stdout. The workflows, exit codes, and decision tree are in [SKILL.md](SKILL.md).

```bash
bun run dev -- agents analyze fixtures/clean.ts
```

That command exits 0. The envelope has `"ok": true` and `"exitCode": 0`.

## Library entry

`src/index.ts` re-exports `analyzeFiles` and `fixFiles`. `package.json` sets `main` to `./dist/index.js`. `bun run build` writes that file. In this checkout, import the functions from `src/index.ts` until you have built `dist/`.

How a file moves from parse to fix is in [the rule pipeline note](docs/rule-pipeline-architecture.md). Contributor notes are in [AGENTS.md](AGENTS.md).

## Develop

`bun run vet` is `bun fastvet`. That script runs `build`, `typecheck`, `fix`, `custom-hooks`, and `test:coverage`. `fix` runs oxlint with `--fix` and oxfmt. `bun run dev` runs the CLI from source.
