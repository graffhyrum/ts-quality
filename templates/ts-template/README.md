# ts-template

`ts-template` is a private TypeScript project in this workspace. `package.json` sets `"packageManager": "bun@1.4.5"` and `"private": true`. You run the sample here after `bun install` at the repository root.

The dev dependencies `@graff/rule-validator`, `@stepdown/analyzer`, `@graffhyrum/crap4ts`, and `mutate4ts` use `workspace:*`. Those specifiers resolve inside this workspace. A directory copied out of the workspace still has them. From the repository root, `bun scripts/export-template.ts` copies the committed template into an empty directory and replaces each `workspace:` specifier from a JSON map. It refuses a specifier the map does not name. The export steps are in [Migration notes](../../docs/MIGRATION.md).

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

The version of each workspace package is the `version` field in that package.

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

`@changesets/cli` is a dev dependency. `bun changeset` runs that package's binary. It is not a script in `package.json`. `package.json` defines `version-packages` as `changeset version` and `release` as `changeset publish`. This package is private, so you can leave those commands unused.
