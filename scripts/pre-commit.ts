// Staged-file gate. Full `bun run vet` stays on pre-push and CI.
// Usage: bun scripts/pre-commit.ts
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseSelector,
  planCommit,
  type CommitPlan,
  type WorkspaceGate,
} from "./commit-gate.ts";
import { mustRun, run } from "./lib/run.ts";
import { discoverWorkspaceDirs } from "./lib/workspace.ts";

async function main(): Promise<number> {
  const root = process.cwd();
  const selected = await run(
    [
      "bun",
      join(root, "packages/file-selector/src/cli.ts"),
      "--staged",
      "--format",
      "json",
    ],
    { cwd: root, capture: true, captureStderr: true },
  );
  if (selected.exitCode !== 0) {
    if (selected.stderr.length > 0) process.stderr.write(selected.stderr);
    return selected.exitCode;
  }
  let files: readonly string[];
  try {
    files = parseSelector(selected.stdout).files;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 2;
  }
  if (files.length === 0) return 0;

  const workspaces = await discoverWorkspaceDirs(root);
  const manifests: Record<string, { scripts?: Record<string, string> }> = {};
  for (const workspace of workspaces) {
    manifests[workspace] = (await Bun.file(
      join(root, workspace, "package.json"),
    ).json()) as { scripts?: Record<string, string> };
  }
  const plan = planCommit(files, workspaces, manifests);
  try {
    await runPlan(root, plan);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  }
  return 0;
}

async function runPlan(root: string, plan: CommitPlan): Promise<void> {
  if (plan.audit) {
    console.log("pre-commit: audit");
    await mustRun(["bun", "audit"], { cwd: root });
  }
  if (plan.root) {
    console.log("pre-commit: root scripts");
    await mustRun(["bun", "run", "check:root"], { cwd: root });
  }
  for (const gate of plan.workspaces) {
    await runWorkspace(root, gate);
  }
}

async function runWorkspace(root: string, gate: WorkspaceGate): Promise<void> {
  const cwd = join(root, gate.workspace);
  if (gate.formatFiles.length > 0) {
    console.log(`pre-commit: fmt ${gate.workspace}`);
    await mustRun(
      [
        "bun",
        "fmt",
        "--no-script",
        "--check",
        "--no-error-on-unmatched-pattern",
        ...gate.formatFiles,
      ],
      {
        cwd,
      },
    );
  }
  if (gate.lint !== null) {
    console.log(`pre-commit: ${gate.lint} ${gate.workspace}`);
    await mustRun(["bun", "run", gate.lint], { cwd });
  }
  if (
    gate.sourceFiles.length === 0 ||
    (!gate.ruleValidator && !gate.stepdown)
  ) {
    return;
  }
  const dir = await mkdtemp(join(tmpdir(), "ts-quality-files-"));
  const list = join(dir, "files.txt");
  await writeFile(list, `${gate.sourceFiles.join("\n")}\n`);
  if (gate.ruleValidator) {
    console.log(`pre-commit: rule-validator ${gate.workspace}`);
    await mustRun(
      [
        "bun",
        join(root, "packages/rule-validator/src/cli.ts"),
        "--files-from",
        list,
      ],
      { cwd },
    );
  }
  if (gate.stepdown) {
    console.log(`pre-commit: stepdown ${gate.workspace}`);
    await mustRun(
      [
        "bun",
        join(root, "packages/stepdown-rule/src/cli.ts"),
        "analyze",
        "--files-from",
        list,
      ],
      { cwd },
    );
  }
}

if (import.meta.main) {
  process.exit(await main());
}
