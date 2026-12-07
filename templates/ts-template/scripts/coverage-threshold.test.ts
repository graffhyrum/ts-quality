import { expect, test } from "bun:test";
import { evaluateCoverage } from "./coverage-threshold.ts";

test("passes when all gated sources have full LCOV coverage", () => {
  const lcov = [
    lcovRecord("src/index.ts", 1, 1, 4, 4),
    lcovRecord("src/client.ts", 2, 2, 10, 10),
    lcovRecord("config.ts", 1, 1, 3, 3),
  ].join("\n");

  expect(
    evaluateCoverage(lcov, ["src/index.ts", "src/client.ts", "config.ts"]),
  ).toEqual([]);
});

test("a source file with no LCOV record fails the gate", () => {
  const lcov = lcovRecord("src/index.ts", 1, 1, 4, 4);
  const failures = evaluateCoverage(lcov, ["src/index.ts", "src/unused.ts"]);
  expect(failures).toEqual(["src/unused.ts: no coverage record"]);
});

test("an absolute LCOV path matches the repo source path", () => {
  const lcov = lcovRecord(`${process.cwd()}/src/index.ts`, 1, 1, 4, 4);
  expect(evaluateCoverage(lcov, ["src/index.ts"])).toEqual([]);
});

test("a relative ./ LCOV path matches the repo source path", () => {
  const lcov = lcovRecord("./src/index.ts", 1, 1, 4, 4);
  expect(evaluateCoverage(lcov, ["src/index.ts"])).toEqual([]);
});

test("config.ts and src/client.ts are gated and fail when missing or under threshold", () => {
  const lcov = lcovRecord("src/client.ts", 2, 1, 4, 4);
  const failures = evaluateCoverage(lcov, ["src/client.ts", "config.ts"]);
  expect(failures).toEqual([
    "config.ts: no coverage record",
    "src/client.ts: 50.0% functions (threshold 100%), 100.0% lines (threshold 100%)",
  ]);
});

test("excludes *.test.ts and src/client-browser.ts from missing and threshold checks", () => {
  const lcov = [
    lcovRecord("src/index.ts", 1, 1, 4, 4),
    lcovRecord("src/index.test.ts", 2, 0, 10, 0),
    lcovRecord("src/client-browser.ts", 3, 0, 12, 0),
  ].join("\n");

  const failures = evaluateCoverage(lcov, [
    "src/index.ts",
    "src/index.test.ts",
    "config.test.ts",
    "src/client-browser.ts",
  ]);
  expect(failures).toEqual([]);
});

test("fails when function coverage is below threshold", () => {
  const lcov = lcovRecord("src/index.ts", 2, 1, 4, 4);
  const failures = evaluateCoverage(lcov, ["src/index.ts"]);
  expect(failures).toEqual([
    "src/index.ts: 50.0% functions (threshold 100%), 100.0% lines (threshold 100%)",
  ]);
});

test("fails when line coverage is below threshold", () => {
  const lcov = lcovRecord("src/index.ts", 2, 2, 4, 3);
  const failures = evaluateCoverage(lcov, ["src/index.ts"]);
  expect(failures).toEqual([
    "src/index.ts: 100.0% functions (threshold 100%), 75.0% lines (threshold 100%)",
  ]);
});

test("fails when no eligible source files exist", () => {
  const failures = evaluateCoverage("", [
    "src/client-browser.ts",
    "src/index.test.ts",
  ]);
  expect(failures).toEqual(["no eligible source files"]);
});

function lcovRecord(
  path: string,
  functionsFound: number,
  functionsHit: number,
  linesFound: number,
  linesHit: number,
): string {
  return [
    "TN:",
    `SF:${path}`,
    `FNF:${functionsFound}`,
    `FNH:${functionsHit}`,
    `LF:${linesFound}`,
    `LH:${linesHit}`,
    "end_of_record",
  ].join("\n");
}
