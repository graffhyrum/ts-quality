import { expect, test } from "bun:test";
import { formatDuration, formatSummaryLine } from "./reporter-format.ts";

test("formatDuration formats sub-second, seconds, minutes, and non-positive values", () => {
  expect(formatDuration(-5)).toBe("0ms");
  expect(formatDuration(Number.NaN)).toBe("0ms");
  expect(formatDuration(42)).toBe("42ms");
  expect(formatDuration(999.6)).toBe("1.00s");
  expect(formatDuration(1240)).toBe("1.24s");
  expect(formatDuration(65_000)).toBe("1m 05s");
});

test("formatSummaryLine formats passed, failed, and aborted outcomes", () => {
  expect(
    formatSummaryLine(
      {
        ok: true,
        exitCode: 0,
        totalDurationMs: 1282,
        steps: [
          { id: "fmt", label: "fmt", status: "passed", durationMs: 20 },
          { id: "lint", label: "lint", status: "passed", durationMs: 30 },
        ],
      },
      2,
    ),
  ).toBe("vet: 2/2 checks passed (1.28s)");

  expect(
    formatSummaryLine(
      {
        ok: false,
        reason: "aborted",
        exitCode: 130,
        totalDurationMs: 500,
        steps: [{ id: "fmt", label: "fmt", status: "passed", durationMs: 20 }],
        failures: [],
      },
      2,
    ),
  ).toBe("vet: aborted (1/1 passed, 500ms)");
});
