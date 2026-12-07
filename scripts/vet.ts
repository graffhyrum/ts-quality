// Single root gate. CI, release, and the pre-push hook run this and nothing else.
// Usage: bun scripts/vet.ts
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type GateStep = {
  readonly label: string;
  readonly argv: readonly string[];
};

export type Check = {
  readonly check: string;
  readonly exitCode: number | string;
  readonly seconds: number;
};

export function gateSteps(smokeDir: string): readonly GateStep[] {
  return [
    { label: "audit", argv: ["bun", "audit"] },
    { label: "check:root", argv: ["bun", "run", "check:root"] },
    { label: "packages", argv: ["bun", "scripts/vet-all.ts"] },
    {
      label: "plain-tests",
      argv: ["bun", "scripts/vet-all.ts", "--plain-tests"],
    },
    { label: "smoke", argv: ["bun", "scripts/smoke-export.ts", smokeDir] },
  ];
}

function status(exitCode: number): string {
  return exitCode === 0 ? "ok" : `FAIL(${exitCode})`;
}

export async function runGate(
  steps: readonly GateStep[],
): Promise<readonly Check[]> {
  // Sequential on purpose: the workspace gates include mutation testing, which
  // writes temporary mutations into source files. Running the two vet-all
  // passes concurrently let plain tests read those mutated files.
  const checks: Check[] = [];
  for (const step of steps) {
    console.log(`vet: ${step.label} running`);
    const start = performance.now();
    let exitCode = 1;
    try {
      const proc = Bun.spawn([...step.argv], {
        stdout: "inherit",
        stderr: "inherit",
      });
      exitCode = await proc.exited;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      process.stderr.write(`vet: ${step.label}: ${message}\n`);
    }
    const seconds = Number(((performance.now() - start) / 1000).toFixed(1));
    console.log(`vet: ${step.label} ${status(exitCode)} ${seconds}s`);
    checks.push({ check: step.label, exitCode, seconds });
  }
  return checks;
}

async function main(): Promise<void> {
  const started = performance.now();
  const smokeDir = await mkdtemp(join(tmpdir(), "ts-quality-smoke-"));
  const checks = await runGate(gateSteps(smokeDir));
  const total = Number(((performance.now() - started) / 1000).toFixed(1));
  console.table([...checks, { check: "total", exitCode: "-", seconds: total }]);
  const failed = checks.filter((check) => check.exitCode !== 0);
  if (failed.length > 0) {
    console.error(
      `vet: failed: ${failed.map((check) => check.check).join(", ")}`,
    );
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  await main();
}
