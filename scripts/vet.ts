// Single root gate. CI, release, and the pre-push hook run this and nothing else.
// Usage: bun scripts/vet.ts
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mustRun } from "./lib/run.ts";

export type GateStep = {
  readonly label: string;
  readonly argv: readonly string[];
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

async function main(): Promise<void> {
  const smokeDir = await mkdtemp(join(tmpdir(), "ts-quality-smoke-"));
  for (const step of gateSteps(smokeDir)) {
    console.log(`vet: ${step.label}`);
    await mustRun(step.argv);
  }
}

if (import.meta.main) {
  await main();
}
