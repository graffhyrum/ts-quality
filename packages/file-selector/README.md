# file-selector

`@graffhyrum/file-selector` lists the paths a hook should pass to a quality gate. You use it when the gate must read the same bytes that are staged, or the same bytes that changed since a revision.

The command-line interface (CLI) is `file-selector` (`src/cli.ts`). The package is private. The license in `package.json` is MIT.

## Run it

You need [Bun](https://bun.sh) 1.4.5 and a git checkout. From this directory, after `bun install` at the repository root, print the flags:

```bash
bun src/cli.ts --help
```

`--help` exits 0.

The default mode is `--staged`. It reads the git index. Text output is a newline-separated path list for a tool that accepts `--files-from -`. An empty selection writes zero bytes and exits 0.

```bash
bun src/cli.ts --format json
```

JSON output is one document. The keys are `schema`, `files`, `renames`, and `deletes`. `schema` is `ts-quality/file-selector/v1`. `files` is an array of paths. `renames` is an array of `{ "from", "to" }` objects. `deletes` is an array of paths. When nothing is selected, those three arrays are empty.

## What the list leaves out

Deletes are omitted from the text list. A rename's text line is the new path. Exit 1 writes the reason to stderr and leaves stdout empty. In the default `--staged` mode, that exit means a selected path differs between the index and the worktree. With `--since`, that exit means a selected path differs between `HEAD` and the worktree. A path can match the index and still exit 1 under `--since` when the worktree differs from `HEAD`. Exit 2 means a usage error, a directory that is not a git repository, or a git failure. Stdout is empty in that case too.

`--since <rev>` lists changes in `<rev>...HEAD`. You cannot combine it with `--staged`. `--cwd <dir>` sets the directory used to find the repository. `--version` prints the `version` field from `package.json`.

`bun src/cli.ts --help` is the full option list.
