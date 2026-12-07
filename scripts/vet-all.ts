// Runs each workspace's own `vet` script in its own directory and process, so
// per-package bunfig.toml thresholds and test module caches stay isolated, then
// runs any extra gates declared in EXTRA_GATES.
// Usage: bun scripts/vet-all.ts [--plain-tests] [dir-suffix...]
//   --plain-tests runs plain sequential `bun test` per package (catches cross-file mock leaks
//   that the parallel coverage runs hide).
import { discoverWorkspaceDirs, EXTRA_GATES } from "./lib/workspace.ts";

const args = process.argv.slice(2);
const plainTests = args.includes("--plain-tests");
const only = args.filter((arg) => !arg.startsWith("--"));

type Check = {
  readonly check: string;
  readonly exitCode: number | string;
  readonly seconds: number;
};

const checks: Check[] = [];
const failures: string[] = [];
const started = performance.now();

const dirs = await discoverWorkspaceDirs();
for (const target of dirs) {
  if (only.length > 0 && !only.some((name) => target.endsWith(name))) continue;
  const gates = ["vet", ...(EXTRA_GATES[target] ?? [])];
  const commands = plainTests
    ? [["bun", "test"]]
    : gates.map((gate) => ["bun", "run", gate]);
  for (const argv of commands) {
    const label = `${target} ${argv.join(" ")}`;
    console.log(`vet-all: ${label} running`);
    const stepStart = performance.now();
    let exitCode = 1;
    try {
      const proc = Bun.spawn([...argv], {
        cwd: target,
        stdout: "inherit",
        stderr: "inherit",
      });
      exitCode = await proc.exited;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      console.error(`vet-all: ${label}: ${message}`);
    }
    const seconds = Number(((performance.now() - stepStart) / 1000).toFixed(1));
    console.log(
      `vet-all: ${label} ${exitCode === 0 ? "ok" : `FAIL(${exitCode})`} ${seconds}s`,
    );
    checks.push({ check: label, exitCode, seconds });
    if (exitCode !== 0) failures.push(label);
  }
}

const total = Number(((performance.now() - started) / 1000).toFixed(1));
console.table([...checks, { check: "total", exitCode: "-", seconds: total }]);
if (failures.length > 0) {
  console.error(`vet-all: failed: ${failures.join(", ")}`);
  process.exit(1);
}
