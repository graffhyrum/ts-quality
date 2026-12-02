# ts-template

`ts-template` is a private TypeScript project you copy when you want Bun, a sample app, and a gate that prints nothing when it passes. `package.json` sets `"packageManager": "bun@1.4.5"` and `"private": true`.

## Run the sample

You need [Bun](https://bun.sh) 1.4.5. From this directory, after `bun install` at the repository root, start the sample:

```bash
bun run start
```

`bun run start` is `bun src/index.ts`. It prints `Todo app listening on http://localhost:` and the port. `config.ts` reads `PORT` with `@arkenv/core` and defaults that value to 3000. `NODE_ENV` defaults to `development`. The page served at `/` has the title `Multi-tenant Todo`.

`bun run dev` is `bun --watch src/index.ts`. `bun run build` writes `./dist` with `bun build`.

## Run the gate

```bash
bun run vet
```

`scripts/vet.ts` runs these steps in order. A passing step prints nothing. A failing step prints `vet: step "<label>" failed` and the step's output, then exits with that step's code.

| Step           | Script                   |
| -------------- | ------------------------ |
| fmt            | `bun run fmt:check`      |
| audit          | `bun audit`              |
| typecheck      | `bun run typecheck`      |
| lint           | `bun run lint`           |
| rule-validator | `bun run rule-validator` |
| stepdown       | `bun run stepdown`       |
| crap4ts        | `bun run crap4ts`        |
| mutate4ts      | `bun run mutate4ts`      |
| test           | `bun run test:coverage`  |

`bun audit` needs network access. `bun run fmt` writes formatting. `bun run lint:fix` writes lint fixes. `fmt:check` is `bun fmt --no-script --check`. `typecheck` is `bun check`. `lint` is `bun lint --type-aware`. `test:coverage` is `scripts/coverage-threshold.ts`, which requires 100% function coverage and 100% line coverage for the files it gates.

The dev dependencies are the workspace packages `@graff/rule-validator`, `@stepdown/analyzer`, `@graffhyrum/crap4ts`, and `mutate4ts`. Their versions are the `version` fields in those packages.

This directory has no `prepare` script and no `.husky` directory. Run `bun run vet` yourself before you commit. [`.github/workflows/ci.yml`](.github/workflows/ci.yml) in this template runs `bun install --frozen-lockfile` and `bun run vet` on a pull request and on a push to `main`. In the `ts-quality` checkout, GitHub Actions runs [the repository root workflow](../../.github/workflows/ci.yml). The comment in that file says package `.github` workflows are imported history and never execute in this repository.

## Commands

| Command                 | Script                                                |
| ----------------------- | ----------------------------------------------------- |
| `bun run dev`           | `bun --watch src/index.ts`                            |
| `bun run build`         | `bun build src/index.ts --target bun --outdir ./dist` |
| `bun run start`         | `bun src/index.ts`                                    |
| `bun run test`          | `bun test`                                            |
| `bun run test:coverage` | `bun scripts/coverage-threshold.ts`                   |
| `bun run typecheck`     | `bun check`                                           |
| `bun run lint`          | `bun lint --type-aware`                               |
| `bun run fmt`           | `bun fmt --no-script`                                 |
| `bun run vet`           | `bun scripts/vet.ts`                                  |

The same rules for agents are in [AGENTS.md](AGENTS.md).

## Changesets

`bun changeset`, `bun run version-packages`, and `bun run release` are in `package.json`. `version-packages` is `changeset version`. `release` is `changeset publish`. This package is private, so you can leave those scripts unused.
