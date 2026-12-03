import { expect, test } from "bun:test";
import { gateSteps } from "./vet.ts";

test("vet is audit, root, packages, plain tests, and smoke", () => {
  expect(gateSteps("/tmp/ts-quality-smoke").map((step) => step.label)).toEqual([
    "audit",
    "check:root",
    "packages",
    "plain-tests",
    "smoke",
  ]);
  expect(
    gateSteps("/tmp/ts-quality-smoke").map((step) => [...step.argv]),
  ).toEqual([
    ["bun", "audit"],
    ["bun", "run", "check:root"],
    ["bun", "scripts/vet-all.ts"],
    ["bun", "scripts/vet-all.ts", "--plain-tests"],
    ["bun", "scripts/smoke-export.ts", "/tmp/ts-quality-smoke"],
  ]);
});
