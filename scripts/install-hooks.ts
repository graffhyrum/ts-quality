// Points this checkout at githooks/. Skips a non-worktree install so `bun install`
// in an exported tree or a tarball does not fail. The exported template does not
// run this script.
import { run } from "./lib/run.ts";

const inside = await run(["git", "rev-parse", "--is-inside-work-tree"], {
  capture: true,
  captureStderr: true,
});
if (inside.exitCode !== 0 || inside.stdout.trim() !== "true") {
  process.exit(0);
}
const set = await run(["git", "config", "core.hooksPath", "githooks"]);
process.exit(set.exitCode);
