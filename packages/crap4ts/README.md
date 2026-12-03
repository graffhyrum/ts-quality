# crap4ts

`@graffhyrum/crap4ts` scores each function with Change Risk Analysis and Predictions (CRAP). You use it when you want one number per function from its complexity and its coverage.

The command-line interface (CLI) is `crap4ts` (`src/index.ts`). `computeCrapScore` in `src/crap/score.ts` returns `complexity * complexity * (1 - coverage)^3 + complexity`. Missing coverage counts as 0. A function is crappy when its score is greater than or equal to the threshold. The default threshold is 30.

A complexity of 10 and a coverage of 0 scores 110. The same complexity with a coverage of 1 scores 10. Those two cases are tests in `src/crap/score.test.ts`.

## Run the CLI

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root, print the version and the flags:

```bash
bun src/index.ts --version
bun src/index.ts --help
```

`--version` prints the `version` field from `package.json`. `--help` exits 0.

`bun run score` runs this command:

```bash
bun src/index.ts -c coverage/lcov.info -f lcov --exclude "**/*.test.ts" --quiet
```

The command reads `coverage/lcov.info`. A missing coverage file exits 2 and prints the path it could not read.

## Read a score

You pass a coverage file with `-c` or `--coverage`. `-f` or `--format` is `istanbul`, `lcov`, or `v8`. The default format is auto-detect. `-o` or `--output` is `table`, `json`, or `html`. The default table lists crappy functions. `--all` lists every scored function.

`--project-threshold` is the percent of crappy functions that flags the project. The default is 0. `summarize` flags the project when that percent is greater than the threshold. One crappy function among ten is 10 percent. At the default of 0, and with no baseline, that 10 percent flags the project. A threshold of 20 does not. With no baseline, exit 0 means the project is not flagged, and exit 1 means it is flagged. A usage error exits 2.

`--init` looks for a supported test runner. The message names Bun. It exits 1 when it finds none.

`bun src/index.ts --help` lists every flag, including baseline and file-list options.

## Develop

`bun run vet` runs `scripts/vet.ts` in this order: `lint`, `fmt`, `check`, `rule-validator`, `stepdown-rule`, `fmt`, and `gate`. `gate` runs `bun test --coverage --only-failures`, then `bun run score`.

Contributor notes are in [AGENTS.md](AGENTS.md). The license in `package.json` is MIT. The text is [LICENSE](LICENSE).
