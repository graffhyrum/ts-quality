import { expect, test } from "bun:test";
import { gateSteps } from "./vet.ts";

test("vet is audit, root, packages, and plain tests", () => {
  expect(gateSteps().map((step) => step.label)).toEqual([
    "audit",
    "check:root",
    "packages",
    "plain-tests",
  ]);
  expect(gateSteps().map((step) => [...step.argv])).toEqual([
    ["bun", "audit"],
    ["bun", "run", "check:root"],
    ["bun", "scripts/vet-all.ts"],
    ["bun", "scripts/vet-all.ts", "--plain-tests"],
  ]);
});
