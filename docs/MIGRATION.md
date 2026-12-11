# ts-quality monorepo: migration notes

## Why one repository
rule-validator, stepdown-rule, crap4ts, and mutate4ts gate each other (each uses the others as
dev tools). As separate repos that coupling was a cycle of
GitHub-ref dev dependencies: a security fix in one root could not pass `bun audit` until the others
had released. Here they link with `workspace:*`, so one lockfile and one `bun audit` cover the
whole graph and a fix lands in one change.

`graffhyrum/ts-template` is not part of this workspace. It is its own repository and the source of
truth for the project template. It consumes published releases from this monorepo.

## Layout
- `packages/<tool>`: each tool keeps its package name, bin name, config, bunfig thresholds, and
  scripts. Gates run inside the package directory (`scripts/vet-all.ts`), never as one root
  `bun test`, so per-package coverage thresholds and test module caches stay separate.
- `bunfig.toml` sets `linker = "isolated"`: each package sees only its declared dependencies.
- History: each original tool repo was moved under its directory in one commit and merged without
  rewriting. Original tags are kept with a directory prefix (`crap4ts/v2.1.3`).
- The project template lives in [`graffhyrum/ts-template`](https://github.com/graffhyrum/ts-template).

## Gates

`bun run vet` (`scripts/vet.ts`) is the single gate. CI (push to `main`, plus `workflow_dispatch`) and `release.yml` install Bun 1.4.5 and run that command. It runs, in order:

| Step | What it checks |
| --- | --- |
| `bun audit` | whole workspace graph, no overrides |
| `bun run check:root` | root scripts: format, lint, typecheck, unit tests |
| `bun scripts/vet-all.ts` | each package's own gates in its own directory, then `EXTRA_GATES` |
| `bun scripts/vet-all.ts --plain-tests` | plain sequential `bun test` per package (catches cross-file mock leaks) |

`bun install` sets `core.hooksPath` to `githooks` in a git work tree. `githooks/pre-commit` checks the staged files. `githooks/pre-push` runs `bun run vet`.

## Versions and tags
- Changesets owns versions (`.changeset/`, root `@changesets/cli` only). `privatePackages.tag` is
  `false`: Changesets never tags. `bun run version-packages` runs `changeset version && bun install`
  so workspace versions in `bun.lock` stay current.
- `version.yml` only opens the "Version Packages" PR. That PR is pushed with `GITHUB_TOKEN`, which
  does not trigger workflows: run CI on its branch with "Run workflow" (`ci.yml` has
  `workflow_dispatch`) before merging.
- Release tag per package: `<dir>-v<version>` (e.g. `stepdown-rule-v0.4.7`). Imported tags keep
  `<dir>/v<version>`.

## Release readiness (fail-closed)
`bun run release:plan <dir> --release --repo owner/name` refuses unless the ref is `refs/heads/main`,
the tree is clean, no changesets are pending, and every tool package's version was never released
(neither imported `<dir>/v<version>` nor new `<dir>-v<version>`) and is above every released version.
A package whose `<dir>-v<version>` tag exists and is unchanged since is skipped; changed since is an
error. Without `--release` the plan is a dry run (`kind: "dry-run"`). draft-releases
accepts only `kind: "release"` manifests built at the checked-out commit.

## Distribution
- `release.yml`: manual, main only, serialized, clean checkout of the dispatched commit, every gate,
  readiness, then DRAFT releases. Notes carry the package CHANGELOG section, install URL, and the
  sha256 of every asset. Drafts are not public and create no tag until a maintainer publishes them.
- Tools install by release asset URL, e.g.
  `bun add -d https://github.com/<owner>/ts-quality/releases/download/crap4ts-v2.1.4/graffhyrum-crap4ts-2.1.4.tgz`.
- stepdown-rule is distributed as the `@graffhyrum/stepdown-rule` npm package. There are no
  standalone platform binaries or `dist/release` assets in this repo; installs use npm, and the
  GitHub release carries only the npm tarball. The old repo's `install.sh`/`install.ps1` target its
  own `releases/latest` and are not shipped from here.
- After a maintainer publishes drafts, `bun scripts/verify-release.ts <planDir> <emptyDir>`
  downloads every asset from its public URL, re-hashes it against the manifest, installs each
  tarball by URL, and runs each bin with `--help`.
- The six tool packages publish to the public npm registry under `@graffhyrum`. `publish:npm` runs
  `changeset publish`; the Publish to npm workflow runs it only on `workflow_dispatch` with an
  `NPM_TOKEN` secret. `check:npm` packs every tool and checks its tarball before publication.
  GitHub release tarballs remain an install path. crap4ts' old GitHub Packages publication is
  replaced by the public npm package.
- The original tool repos stay as they are; existing `github:graffhyrum/<tool>#vX` installs keep
  working. They are not synced from here.
- [`graffhyrum/ts-template`](https://github.com/graffhyrum/ts-template) installs these tools from
  published releases. This repository does not export a template tree.

## Verified vs pending
- Verified locally: every gate above.
- Pending a real release: download from an actual GitHub release asset URL.

## Follow-up notes
- Changesets that only named `ts-template` were removed with the embedded copy. Versioning of that project belongs in `graffhyrum/ts-template`.
- `draft-releases.ts` checks every tag before creating any draft; only gh's exact `release not found`
  counts as absent, and any other lookup failure (auth, network, rate limit) stops the run. If a run stops partway, the next
  run refuses and names the leftover releases; review and delete leftover drafts
  (`gh release delete <tag> --repo <repo>`) or publish them, then rerun.
