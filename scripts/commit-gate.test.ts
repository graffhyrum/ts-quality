import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  auditTouched,
  lintScript,
  owningWorkspace,
  packageRelative,
  parseSelector,
  planCommit,
  rootGateTouched,
  STATIC_GATES,
} from "./commit-gate.ts";

const workspaces = [
  "packages/file-selector",
  "packages/rule-validator",
  "templates/ts-template",
];

describe("commit gate", () => {
  test("picks the longest workspace prefix", () => {
    expect(
      owningWorkspace("packages/rule-validator/src/cli.ts", workspaces),
    ).toBe("packages/rule-validator");
    expect(owningWorkspace("scripts/vet.ts", workspaces)).toBeNull();
  });

  test("package paths stay relative", () => {
    expect(
      packageRelative(
        "packages/rule-validator",
        "packages/rule-validator/src/cli.ts",
      ),
    ).toBe("src/cli.ts");
    expect(() =>
      packageRelative(
        "packages/rule-validator",
        "packages/rule-validator/../escape.ts",
      ),
    ).toThrow("package-relative");
  });

  test("root scripts and hook files run check:root", () => {
    expect(rootGateTouched(["README.md"])).toBe(false);
    expect(rootGateTouched(["scripts/vet.ts"])).toBe(true);
    expect(rootGateTouched(["githooks/pre-commit"])).toBe(true);
    expect(rootGateTouched(["package.json"])).toBe(true);
  });

  test("a lockfile or manifest runs audit", () => {
    expect(auditTouched(["README.md"])).toBe(false);
    expect(auditTouched(["bun.lock"])).toBe(true);
    expect(auditTouched(["packages/crap4ts/package.json"])).toBe(true);
  });

  test("lint follows the package script", () => {
    expect(lintScript({ lint: "oxlint ." })).toBe("lint");
    expect(lintScript({ check: "bunx oxlint . && bunx oxfmt --check ." })).toBe(
      "check",
    );
    expect(lintScript({ check: "tsc --noEmit" })).toBeNull();
    expect(lintScript(undefined)).toBeNull();
  });

  test("an empty selection plans no tool", () => {
    expect(planCommit([], workspaces, {})).toEqual({
      root: false,
      audit: false,
      workspaces: [],
    });
  });

  test("markdown is formatted and linted, and does not start a scanner", () => {
    const plan = planCommit(["packages/rule-validator/README.md"], workspaces, {
      "packages/rule-validator": { scripts: { check: "bunx oxlint ." } },
    });
    expect(plan.workspaces).toEqual([
      {
        workspace: "packages/rule-validator",
        formatFiles: ["README.md"],
        lint: "check",
        sourceFiles: [],
        ruleValidator: false,
        stepdown: false,
      },
    ]);
  });

  test("source in a gated package is listed for both static tools", () => {
    const plan = planCommit(
      ["packages/crap4ts/src/index.ts", "packages/file-selector/src/cli.ts"],
      ["packages/crap4ts", "packages/file-selector"],
      {
        "packages/crap4ts": { scripts: { lint: "oxlint src/" } },
        "packages/file-selector": { scripts: { lint: "oxlint src" } },
      },
    );
    const crap = plan.workspaces.find(
      (gate) => gate.workspace === "packages/crap4ts",
    );
    const selector = plan.workspaces.find(
      (gate) => gate.workspace === "packages/file-selector",
    );
    expect(crap?.sourceFiles).toEqual(["src/index.ts"]);
    expect(crap?.ruleValidator).toBe(true);
    expect(crap?.stepdown).toBe(true);
    expect(selector?.ruleValidator).toBe(false);
    expect(selector?.stepdown).toBe(false);
    expect(selector?.lint).toBe("lint");
  });

  test("selector stdout must be the v1 document", () => {
    expect(parseSelector("").files).toEqual([]);
    expect(
      parseSelector(
        `${JSON.stringify({
          schema: "ts-quality/file-selector/v1",
          files: ["a.ts"],
          renames: [],
          deletes: [],
        })}\n`,
      ).files,
    ).toEqual(["a.ts"]);
    expect(() => parseSelector("{}\n")).toThrow("file-selector");
  });

  test("static gates name real workspaces and skip file-selector", () => {
    for (const dir of Object.keys(STATIC_GATES)) {
      expect(existsSync(`${dir}/package.json`)).toBe(true);
    }
    expect(STATIC_GATES["packages/file-selector"]).toBeUndefined();
  });
});
