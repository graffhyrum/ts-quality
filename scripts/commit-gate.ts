// Plans the pre-commit gate from a file-selector document. An empty source list
// must not start rule-validator or stepdown-rule: an empty --files-from is a full scan.

export const SELECTOR_SCHEMA = "ts-quality/file-selector/v1";

export const FORMAT_EXT = /\.(?:tsx?|jsx?|mjs|cjs|json|md|css|html)$/;
export const SOURCE_EXT = /\.(?:tsx?|jsx?|mts|cts|mjs|cjs)$/;

/** Workspaces whose own `vet` already runs these tools. file-selector does not. */
export const STATIC_GATES: Readonly<
  Record<
    string,
    { readonly ruleValidator: boolean; readonly stepdown: boolean }
  >
> = {
  "packages/crap4ts": { ruleValidator: true, stepdown: true },
  "packages/deslop-please-ts": { ruleValidator: true, stepdown: true },
  "packages/mutate4ts": { ruleValidator: true, stepdown: true },
  "packages/rule-validator": { ruleValidator: true, stepdown: true },
  "packages/stepdown-rule": { ruleValidator: true, stepdown: true },
  "templates/ts-template": { ruleValidator: true, stepdown: true },
};

const ROOT_FILES = new Set(["package.json", "tsconfig.json", "bunfig.toml"]);

export type WorkspaceGate = {
  readonly workspace: string;
  readonly formatFiles: readonly string[];
  readonly lint: "lint" | "check" | null;
  readonly sourceFiles: readonly string[];
  readonly ruleValidator: boolean;
  readonly stepdown: boolean;
};

export type CommitPlan = {
  readonly root: boolean;
  readonly audit: boolean;
  readonly workspaces: readonly WorkspaceGate[];
};

export function owningWorkspace(
  path: string,
  workspaces: readonly string[],
): string | null {
  let best: string | null = null;
  for (const workspace of workspaces) {
    if (path === workspace || path.startsWith(`${workspace}/`)) {
      if (best === null || workspace.length > best.length) best = workspace;
    }
  }
  return best;
}

export function packageRelative(workspace: string, path: string): string {
  const prefix = `${workspace}/`;
  if (!path.startsWith(prefix)) {
    throw new Error(`${path} is not under ${workspace}`);
  }
  const relative = path.slice(prefix.length);
  if (
    relative === "" ||
    relative.startsWith("/") ||
    relative.split("/").includes("..")
  ) {
    throw new Error(`${path} is not a package-relative path`);
  }
  return relative;
}

export function rootGateTouched(paths: readonly string[]): boolean {
  return paths.some(
    (path) =>
      path.startsWith("scripts/") ||
      path.startsWith("githooks/") ||
      ROOT_FILES.has(path),
  );
}

export function auditTouched(paths: readonly string[]): boolean {
  return paths.some(
    (path) => path === "bun.lock" || path.endsWith("package.json"),
  );
}

export function lintScript(
  scripts: Readonly<Record<string, string>> | undefined,
): "lint" | "check" | null {
  if (scripts?.lint) return "lint";
  if (scripts?.check?.includes("oxlint")) return "check";
  return null;
}

export function parseSelector(stdout: string): {
  readonly files: readonly string[];
} {
  if (stdout.trim() === "") return { files: [] };
  const parsed: unknown = JSON.parse(stdout);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("schema" in parsed) ||
    parsed.schema !== SELECTOR_SCHEMA ||
    !("files" in parsed) ||
    !Array.isArray(parsed.files) ||
    !parsed.files.every((file) => typeof file === "string")
  ) {
    throw new Error(
      "file-selector: stdout is not a ts-quality/file-selector/v1 document",
    );
  }
  return { files: parsed.files };
}

export function planCommit(
  files: readonly string[],
  workspaces: readonly string[],
  manifests: Readonly<
    Record<string, { readonly scripts?: Readonly<Record<string, string>> }>
  >,
): CommitPlan {
  const groups = new Map<string, string[]>();
  for (const file of files) {
    const workspace = owningWorkspace(file, workspaces);
    if (workspace === null) continue;
    const list = groups.get(workspace) ?? [];
    list.push(file);
    groups.set(workspace, list);
  }
  const planned: WorkspaceGate[] = [];
  for (const workspace of [...groups.keys()].sort()) {
    const paths = groups.get(workspace) ?? [];
    const relative = paths.map((path) => packageRelative(workspace, path));
    const sourceFiles = relative.filter((path) => SOURCE_EXT.test(path));
    const gates = STATIC_GATES[workspace];
    planned.push({
      workspace,
      formatFiles: relative.filter((path) => FORMAT_EXT.test(path)),
      lint: lintScript(manifests[workspace]?.scripts),
      sourceFiles,
      ruleValidator: gates?.ruleValidator === true && sourceFiles.length > 0,
      stepdown: gates?.stepdown === true && sourceFiles.length > 0,
    });
  }
  return {
    root: rootGateTouched(files),
    audit: auditTouched(files),
    workspaces: planned,
  };
}
