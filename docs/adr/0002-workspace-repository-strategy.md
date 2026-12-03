# 0002: Workspace repository strategy

## Status

Accepted, 2026-12-03. The monorepo tracks every package and publishes standalone mirrors from it.

## Context

Six packages live under `packages/` and `templates/`. Four of them exist only in this repository. Two also have standalone repositories: `graffhyrum/deslop-please-ts` and `graffhyrum/ts-template`.

Embedding a package that has its own repository invites drift. We considered git submodules and git subtrees to link the two copies. No package is co-developed in both directions. `release-plan.ts` treats this repository as the release authority, and `export-template.ts` already exports `templates/ts-template` outward.

## Decision

Use neither submodules nor subtrees. This monorepo holds the single source of truth for every package. Standalone repositories are mirrors, synced outward from this repository through the release and export flow.

`packages/deslop-please-ts` is tracked here like the other packages. Its standalone repository keeps published tarball URLs in its manifest, while this copy uses `workspace:*` specifiers. That difference is expected and is not drift.

## Consequences

A contributor clones one repository and gets every package. CI needs no recursive checkout, and no contributor has to initialize a submodule.

A change to a package made only in a standalone mirror will be overwritten on the next sync. The mirror has no authority. Retiring a mirror is a separate operator decision, because deleting a remote repository cannot be undone.

If a package later needs sustained two-way development, revisit a subtree. A subtree avoids the clone and CI cost of a submodule, but it merges a second history into this one and makes splitting it back out harder. Adopt it only when that need is real.
