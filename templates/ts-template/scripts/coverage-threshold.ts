import {
  COVERAGE_TARGET,
  runCoverageTests,
  type StepOutcome,
} from "./capture.ts";

const FUNCTION_THRESHOLD = 100;
const LINE_THRESHOLD = 100;

const sourceMatcher = new Bun.Glob(COVERAGE_TARGET.sourceGlob);
const excludeMatchers = COVERAGE_TARGET.excludePatterns.map(
  (pattern) => new Bun.Glob(pattern),
);
const extraGatedFiles: ReadonlySet<string> = new Set(
  COVERAGE_TARGET.extraFiles,
);

if (import.meta.main) {
  await main();
}

async function main(): Promise<void> {
  const testOutcome = await runCoverageTests();
  if (testOutcome.kind !== "passed") {
    const exitCode = testOutcome.kind === "failed" ? testOutcome.exitCode : 130;
    process.stderr.write(`coverage: test failed (exit ${exitCode})\n`);
    if (testOutcome.stdout.length > 0) process.stdout.write(testOutcome.stdout);
    if (testOutcome.stderr.length > 0) process.stderr.write(testOutcome.stderr);
    process.exit(exitCode);
  }
  const thresholdOutcome = await checkCoverageThreshold();
  if (thresholdOutcome.kind === "failed") {
    process.stderr.write(thresholdOutcome.stderr);
    process.exit(thresholdOutcome.exitCode);
  }
  if (thresholdOutcome.kind === "cancelled") {
    process.exit(130);
  }
}

export async function checkCoverageThreshold(
  signal?: AbortSignal,
): Promise<StepOutcome> {
  if (signal?.aborted) {
    return { kind: "cancelled", stdout: "", stderr: "" };
  }
  const lcovFile = Bun.file(COVERAGE_TARGET.lcovPath);
  if (!(await lcovFile.exists())) {
    return {
      kind: "failed",
      exitCode: 1,
      stdout: "",
      stderr: `coverage threshold failed: ${COVERAGE_TARGET.lcovPath} is missing\n`,
    };
  }
  const lcovText = await lcovFile.text();
  if (signal?.aborted) {
    return { kind: "cancelled", stdout: "", stderr: "" };
  }
  const sources = await listEligibleSources();
  if (signal?.aborted) {
    return { kind: "cancelled", stdout: "", stderr: "" };
  }
  const failures = evaluateCoverage(lcovText, sources);
  if (failures.length === 0) {
    return { kind: "passed" };
  }
  return {
    kind: "failed",
    exitCode: 1,
    stdout: "",
    stderr: `coverage threshold failed\n${failures.join("\n")}\n`,
  };
}

export async function listEligibleSources(): Promise<readonly string[]> {
  const found: string[] = [];
  for await (const file of sourceMatcher.scan(".")) {
    const path = normalizePath(file);
    if (!isGatedFile(path)) continue;
    found.push(path);
  }
  await Promise.all(
    [...extraGatedFiles].map(async (extra) => {
      if (await Bun.file(extra).exists()) found.push(extra);
    }),
  );
  return found;
}

export function evaluateCoverage(
  lcovText: string,
  sources: readonly string[],
): string[] {
  const gatedSources = sources.map(normalizePath).filter(isGatedFile);
  if (gatedSources.length === 0) return ["no eligible source files"];
  const records = parseLcov(lcovText);
  const missing = missingRecords(records, gatedSources);
  const low = records
    .filter((file) => isGatedFile(normalizePath(file.path)))
    .flatMap(failureForFile);
  return [...missing, ...low];
}

export function isGatedFile(file: string): boolean {
  const path = normalizePath(file);
  if (excludeMatchers.some((matcher) => matcher.match(path))) return false;
  if (extraGatedFiles.has(path)) return true;
  return sourceMatcher.match(path);
}

function missingRecords(
  files: readonly FileCoverage[],
  sources: readonly string[],
): string[] {
  const covered = coveredPaths(files);
  return sources.filter((source) => !covered.has(source)).map(missingMessage);
}

function coveredPaths(files: readonly FileCoverage[]): ReadonlySet<string> {
  return new Set(files.map((file) => normalizePath(file.path)));
}

function missingMessage(source: string): string {
  return `${source}: no coverage record`;
}

function failureForFile(file: FileCoverage): string[] {
  const path = normalizePath(file.path);
  const functions = percent(file.functionsHit, file.functionsFound);
  const lines = percent(file.linesHit, file.linesFound);
  if (functions >= FUNCTION_THRESHOLD && lines >= LINE_THRESHOLD) return [];
  return [
    `${path}: ${functions.toFixed(1)}% functions (threshold ${FUNCTION_THRESHOLD}%), ${lines.toFixed(1)}% lines (threshold ${LINE_THRESHOLD}%)`,
  ];
}

function normalizePath(file: string): string {
  const slash = file.replaceAll("\\", "/");
  const cwd = `${process.cwd().replaceAll("\\", "/")}/`;
  const relative = slash.startsWith(cwd) ? slash.slice(cwd.length) : slash;
  if (relative.startsWith("./")) return relative.slice(2);
  return relative;
}

function percent(hit: number, found: number): number {
  if (found === 0) return 100;
  return (hit / found) * 100;
}

type FileCoverage = {
  readonly path: string;
  readonly functionsFound: number;
  readonly functionsHit: number;
  readonly linesFound: number;
  readonly linesHit: number;
};

function parseLcov(text: string): readonly FileCoverage[] {
  return text.split("end_of_record").flatMap(parseRecord);
}

function parseRecord(record: string): readonly FileCoverage[] {
  const path = readField(record, "SF:");
  if (path === undefined) return [];
  return [
    {
      path,
      functionsFound: readCount(record, "FNF:"),
      functionsHit: readCount(record, "FNH:"),
      linesFound: readCount(record, "LF:"),
      linesHit: readCount(record, "LH:"),
    },
  ];
}

function readCount(record: string, prefix: string): number {
  const raw = readField(record, prefix);
  if (raw === undefined) return 0;
  const value = Number.parseInt(raw, 10);
  if (Number.isNaN(value)) return 0;
  return value;
}

function readField(record: string, prefix: string): string | undefined {
  for (const line of record.split("\n")) {
    if (line.startsWith(prefix)) return line.slice(prefix.length).trim();
  }
  return undefined;
}
