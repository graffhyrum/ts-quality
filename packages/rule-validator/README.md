# rule-validator

`@graff/rule-validator` scans TypeScript and JavaScript files for lint-rule violations. You use it when a command-line interface (CLI) should fail the run on those violations.

`bun run src/cli.ts --help` prints the command description. Regex rules live in the `RULES` array in `src/rules.ts`. Abstract syntax tree (AST) rules live in `AST_RULES` in `src/rules/all-rules.ts`. The pass line's rule count is `RULES.length`. The AST rules still run. `src/scan-dedup.ts` combines the two scans.

The package is private. The license in `package.json` is MIT. The text is [LICENSE](LICENSE).

## Scan one file

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root, scan one file:

```bash
bun run src/cli.ts --help
bun run src/cli.ts src/exclude-patterns.ts
```

`--help` exits 0. The file scan exits 0 and prints a pass line for 1 file. The count in that line is the length of `RULES`.

With no baseline, warnings still exit 0 and errors exit 1 (`outcomeExitCode` in `src/run-frame.ts`). A usage error exits 2.

`bun run validate` is `bun run src/cli.ts` with no pattern. That scan uses `**/*.{ts,tsx,js,jsx}` and the excludes in `src/exclude-patterns.ts`.

## Common flags

The pattern argument is a glob. These flags are on `rule-validator --help`:

- `--json` prints the legacy scan JSON.
- `--report json` prints the structured report.
- `--files` repeats a path for a scoped run.
- `--baseline`, `--update-baseline`, and `--seed` read or write a violation baseline.
- `-V` or `--version` prints the version from `package.json`.
- `-h` or `--help` prints the flags.

`rule-validator doctor` is a separate command. `src/doctor/cli.ts` defines its flags. File-scoped flags are rejected with that command.

## Configuration

The loader looks for `rule-validator.config.json` from the working directory up to the filesystem root (`findConfigFile` in `src/config.ts`). A missing file changes nothing. The schema allows `exclude` and `rules`. A rule entry allows `exclude`. Any other key is rejected. Invalid JSON throws, and the CLI's top-level catch exits 1.

```json
{
	"exclude": ["legacy/**"],
	"rules": {
		"no-non-null-assertion": { "exclude": ["src/generated/**"] }
	}
}
```

## Call it from TypeScript

`src/index.ts` exports `scanFiles`, `scanFile`, and `RULES`. The package `main` is `./dist/index.js`, which `bun run build` writes. Types come from `bun run build:declaration`.

## Develop

`bun run vet` is `bun run fastvet`. That script runs `build`, `typecheck`, `fix`, `custom-hooks`, and `test:coverage`. `fix` runs oxlint with `--fix` and oxfmt. Contributor notes are in [AGENTS.md](AGENTS.md).
