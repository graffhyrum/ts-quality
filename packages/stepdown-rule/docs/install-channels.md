# Install channels

stepdown-rule ships as Bun source in one release tarball. Users need Bun 1.4.5 or newer on PATH.

| Channel | Publishes | Use when |
| --- | --- | --- |
| **GitHub Release** | `stepdown-analyzer-<version>.tgz` on the `stepdown-rule-v<version>` tag from ts-quality releases | Production installs. Pin a version in the URL. |
| **Bun source** | `src/cli.ts` in any checkout of this repo | Development and review before a release. |

## Install from a tarball

`bun add -d https://github.com/graffhyrum/ts-quality/releases/download/stepdown-rule-v<version>/stepdown-analyzer-<version>.tgz`

The package `bin` points at `src/cli.ts`. Its `#!/usr/bin/env bun` shebang starts Bun when you run `stepdown-rule`.

## Integrity

Release notes list the sha256 of each tarball. Check the digest before you install.

## Run from source

Run `bun install` at the repository root, then `bun run dev` inside `packages/stepdown-rule`.
