import { expect, test } from "bun:test";
import type { GateOutcome } from "./gate-plan.ts";
import {
  createReporter,
  resolveDisplayMode,
  type WritableTarget,
} from "./reporter.ts";

test("resolveDisplayMode handles explicit overrides, non-TTY, CI, TERM=dumb, and terminal height", () => {
  expect(
    resolveDisplayMode({
      requested: "quiet",
      stream: { write: () => {}, isTTY: true, rows: 40 },
      env: {},
      stepCount: 10,
    }),
  ).toBe("quiet");

  expect(
    resolveDisplayMode({
      requested: "auto",
      stream: { write: () => {}, isTTY: false, rows: 40 },
      env: {},
      stepCount: 10,
    }),
  ).toBe("stream");

  expect(
    resolveDisplayMode({
      requested: "auto",
      stream: { write: () => {}, isTTY: true, rows: 40 },
      env: { CI: "true" },
      stepCount: 10,
    }),
  ).toBe("stream");

  expect(
    resolveDisplayMode({
      requested: "auto",
      stream: { write: () => {}, isTTY: true, rows: 40 },
      env: { TERM: "dumb" },
      stepCount: 10,
    }),
  ).toBe("stream");

  expect(
    resolveDisplayMode({
      requested: "auto",
      stream: { write: () => {}, isTTY: true, rows: 12 },
      env: {},
      stepCount: 10,
    }),
  ).toBe("stream");

  expect(
    resolveDisplayMode({
      requested: "auto",
      stream: { write: () => {}, isTTY: true, rows: 13 },
      env: {},
      stepCount: 10,
    }),
  ).toBe("tty");
});

test("quiet reporter emits nothing on pass and splits stdout and stderr on failure", () => {
  const errSink = createMemoryStream();
  const outSink = createMemoryStream();
  const reporter = createReporter({
    mode: "quiet",
    stream: errSink.stream,
    stdout: outSink.stream,
  });

  reporter.onEvent({
    type: "gate:started",
    steps: [{ id: "lint", label: "lint", kind: "concurrent" }],
  });
  reporter.onEvent({
    type: "step:started",
    id: "lint",
    label: "lint",
    kind: "concurrent",
  });
  reporter.onEvent({
    type: "step:finished",
    id: "lint",
    label: "lint",
    status: "passed",
    durationMs: 25,
  });
  reporter.onEvent({
    type: "gate:finished",
    outcome: {
      ok: true,
      exitCode: 0,
      totalDurationMs: 25,
      steps: [{ id: "lint", label: "lint", status: "passed", durationMs: 25 }],
    },
  });
  reporter.dispose();

  expect(errSink.text()).toBe("");
  expect(outSink.text()).toBe("");

  const failErr = createMemoryStream();
  const failOut = createMemoryStream();
  const failReporter = createReporter({
    mode: "quiet",
    stream: failErr.stream,
    stdout: failOut.stream,
  });
  failReporter.onEvent({
    type: "gate:started",
    steps: [{ id: "lint", label: "lint", kind: "concurrent" }],
  });
  failReporter.onEvent({
    type: "gate:finished",
    outcome: failedOutcome(),
  });
  failReporter.dispose();

  expect(failErr.text()).toBe(
    'vet: step "lint" failed (exit 1)\nlint error detail\n',
  );
  expect(failOut.text()).toBe("lint stdout detail\n");
});

test("quiet reporter prints planError on invalid-plan", () => {
  const errSink = createMemoryStream();
  const reporter = createReporter({ mode: "quiet", stream: errSink.stream });
  reporter.onEvent({
    type: "gate:finished",
    outcome: {
      ok: false,
      reason: "invalid-plan",
      exitCode: 2,
      totalDurationMs: 0,
      steps: [],
      failures: [],
      planError: "cycle detected in step dependencies",
    },
  });
  reporter.dispose();

  expect(errSink.text()).toBe(
    "vet: invalid plan: cycle detected in step dependencies\n",
  );
});

test("stream reporter emits clean append-only lines without ANSI escapes", () => {
  const errSink = createMemoryStream({ isTTY: false });
  const outSink = createMemoryStream();
  const reporter = createReporter({
    mode: "auto",
    stream: errSink.stream,
    stdout: outSink.stream,
  });

  reporter.onEvent({
    type: "gate:started",
    steps: [
      { id: "lint", label: "lint", kind: "concurrent" },
      { id: "mutate4ts", label: "mutate4ts", kind: "exclusive" },
    ],
  });
  reporter.onEvent({
    type: "step:started",
    id: "lint",
    label: "lint",
    kind: "concurrent",
  });
  reporter.onEvent({
    type: "step:finished",
    id: "lint",
    label: "lint",
    status: "passed",
    durationMs: 42,
  });
  reporter.onEvent({
    type: "step:started",
    id: "mutate4ts",
    label: "mutate4ts",
    kind: "exclusive",
  });
  reporter.onEvent({
    type: "step:finished",
    id: "mutate4ts",
    label: "mutate4ts",
    status: "passed",
    durationMs: 1240,
  });
  reporter.onEvent({
    type: "gate:finished",
    outcome: {
      ok: true,
      exitCode: 0,
      totalDurationMs: 1282,
      steps: [
        { id: "lint", label: "lint", status: "passed", durationMs: 42 },
        {
          id: "mutate4ts",
          label: "mutate4ts",
          status: "passed",
          durationMs: 1240,
        },
      ],
    },
  });
  reporter.dispose();

  const output = errSink.text();
  expect(output).not.toContain("\x1b[");
  expect(output).toBe(
    [
      "vet: running 2 checks",
      "✓ lint (42ms)",
      "▸ mutate4ts...",
      "✓ mutate4ts (1.24s)",
      "vet: 2/2 checks passed (1.28s)",
      "",
    ].join("\n"),
  );
});

test("tty reporter hides cursor, clamps narrow columns, respects NO_COLOR, ticks, and restores cursor on dispose", async () => {
  let fakeNowNs = 1_000_000_000;
  const errSink = createMemoryStream({
    isTTY: true,
    columns: 22,
    rows: 20,
  });
  const outSink = createMemoryStream();
  const reporter = createReporter({
    mode: "auto",
    stream: errSink.stream,
    stdout: outSink.stream,
    env: { NO_COLOR: "1" },
    nowNs: () => fakeNowNs,
    tickIntervalMs: 5,
  });

  reporter.onEvent({
    type: "gate:started",
    steps: [
      {
        id: "long-step-name-exceeding-width",
        label: "long-step-name-exceeding-width",
        kind: "concurrent",
      },
    ],
  });
  reporter.onEvent({
    type: "step:started",
    id: "long-step-name-exceeding-width",
    label: "long-step-name-exceeding-width",
    kind: "concurrent",
  });

  fakeNowNs += 50_000_000;
  await Bun.sleep(15);

  reporter.dispose();
  reporter.dispose();

  const output = errSink.text();
  expect(output.startsWith("\x1b[?25l")).toBe(true);
  expect(output.endsWith("\x1b[?25h")).toBe(true);
  expect(output).not.toContain("\x1b[32m");
  expect(output).not.toContain("\x1b[36m");
  expect(output).toContain("...");
});

test("tty reporter renders color when NO_COLOR is unset and flushes failure output after final frame", () => {
  const errSink = createMemoryStream({
    isTTY: true,
    columns: 80,
    rows: 20,
  });
  const outSink = createMemoryStream();
  const reporter = createReporter({
    mode: "auto",
    stream: errSink.stream,
    stdout: outSink.stream,
    env: {},
    tickIntervalMs: 1000,
  });

  reporter.onEvent({
    type: "gate:started",
    steps: [{ id: "lint", label: "lint", kind: "concurrent" }],
  });
  reporter.onEvent({
    type: "step:finished",
    id: "lint",
    label: "lint",
    status: "failed",
    durationMs: 10,
  });
  reporter.onEvent({
    type: "gate:finished",
    outcome: failedOutcome(),
  });
  reporter.dispose();

  const output = errSink.text();
  expect(output).toContain("\x1b[31m");
  expect(output).toContain("\x1b[?25h");
  expect(output).toContain(
    'vet: step "lint" failed (exit 1)\nlint error detail',
  );
  expect(outSink.text()).toBe("lint stdout detail\n");
});

function createMemoryStream(
  props: {
    readonly isTTY?: boolean;
    readonly columns?: number;
    readonly rows?: number;
  } = {},
): { readonly stream: WritableTarget; readonly text: () => string } {
  const chunks: string[] = [];
  return {
    stream: {
      write: (chunk) => {
        chunks.push(chunk);
        return true;
      },
      isTTY: props.isTTY,
      columns: props.columns,
      rows: props.rows,
    },
    text: () => chunks.join(""),
  };
}

function failedOutcome(): GateOutcome {
  return {
    ok: false,
    reason: "step-failed",
    exitCode: 1,
    totalDurationMs: 10,
    steps: [{ id: "lint", label: "lint", status: "failed", durationMs: 10 }],
    failures: [
      {
        id: "lint",
        label: "lint",
        exitCode: 1,
        stdout: "lint stdout detail\n",
        stderr: "lint error detail\n",
      },
    ],
  };
}
