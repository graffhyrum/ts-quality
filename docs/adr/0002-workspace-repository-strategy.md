# 0002: Workspace repository strategy

## Status

Accepted, 2026-12-03. Superseded in part, 2026-12-11: `ts-template` is no longer embedded in this repository.

## Context

The quality tools live under `packages/`. `graffhyrum/deslop-please-ts` also has a standalone repository.

`graffhyrum/ts-template` was embedded here under `templates/` and exported outward. That copy is gone. The standalone repository was unarchived and is the single source of truth for the project template. It consumes published releases from this monorepo.

Embedding a package that has its own repository invites drift. We considered git submodules and git subtrees to link two copies. No package is co-developed in both directions.

## Decision

Use neither submodules nor subtrees.

This monorepo is the source of truth for the quality tools under `packages/`. `release-plan.ts` is the release authority for those tools.

`graffhyrum/ts-template` is not a workspace member. It lives in its own repository and depends on published releases from this repo.

`packages/deslop-please-ts` is tracked here like the other packages. Its standalone repository keeps published tarball URLs in its manifest, while this copy uses `workspace:*` specifiers. That difference is expected and is not drift.

## Consequences

A contributor clones one repository and gets every quality tool. CI needs no recursive checkout, and no contributor has to initialize a submodule.

A change to `deslop-please-ts` made only in its standalone mirror will be overwritten on the next sync. That mirror has no authority. Retiring a mirror is a separate operator decision, because deleting a remote repository cannot be undone.

`ts-template` changes belong in `graffhyrum/ts-template`. This repository does not export or version that project.

If a package later needs sustained two-way development, revisit a subtree. A subtree avoids the clone and CI cost of a submodule, but it merges a second history into this one and makes splitting it back out harder. Adopt it only when that need is real.
