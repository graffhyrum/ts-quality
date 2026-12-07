import type {
  GateOutcome,
  StepSummary,
  StepTerminalStatus,
} from "./gate-plan.ts";

export type StepStatus = "pending" | "running" | StepTerminalStatus;

export type StepRowState = StepSummary & {
  status: StepStatus;
  startedAtNs?: number;
  durationMs?: number;
};

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const ANSI_RESET = "\x1b[0m";
const ANSI_GREEN = "\x1b[32m";
const ANSI_RED = "\x1b[31m";
const ANSI_YELLOW = "\x1b[33m";
const ANSI_CYAN = "\x1b[36m";
const ANSI_DIM = "\x1b[90m";

export function formatTtyFrame(input: {
  readonly rows: readonly StepRowState[];
  readonly gateStartedAtNs: number;
  readonly currentNs: number;
  readonly spinnerIndex: number;
  readonly maxWidth: number;
  readonly useColor: boolean;
  readonly renderedLineCount: number;
  readonly finalSummary?: string;
}): { readonly output: string; readonly lineCount: number } {
  const lines: string[] = [];
  const headerText =
    input.finalSummary ??
    formatLiveHeader(
      input.rows,
      nsToMs(input.currentNs - input.gateStartedAtNs),
    );
  lines.push(clampText(headerText, input.maxWidth));

  for (const row of input.rows) {
    lines.push(
      formatTtyRow({
        row,
        currentNs: input.currentNs,
        spinnerIndex: input.spinnerIndex,
        maxWidth: input.maxWidth,
        useColor: input.useColor,
      }),
    );
  }

  const moveUp =
    input.renderedLineCount > 0 ? `\x1b[${input.renderedLineCount}A` : "";
  const body = lines.map((line) => `\x1b[2K${line}\n`).join("");
  return {
    output: `${moveUp}${body}`,
    lineCount: lines.length,
  };
}

export function formatSummaryLine(
  outcome: GateOutcome,
  stepCount: number,
): string {
  let passedCount = 0;
  for (const step of outcome.steps) {
    if (step.status === "passed") passedCount += 1;
  }
  const totalCount =
    outcome.steps.length > 0 ? outcome.steps.length : stepCount;
  const duration = formatDuration(outcome.totalDurationMs);

  if (outcome.ok) {
    return `vet: ${passedCount}/${totalCount} checks passed (${duration})`;
  }
  if (outcome.reason === "aborted") {
    return `vet: aborted (${passedCount}/${totalCount} passed, ${duration})`;
  }
  return `vet: ${outcome.failures.length} failed, ${passedCount}/${totalCount} passed (${duration})`;
}

export function nextSpinnerIndex(current: number): number {
  return (current + 1) % SPINNER_FRAMES.length;
}

function formatLiveHeader(
  rows: readonly StepRowState[],
  elapsedMs: number,
): string {
  let doneCount = 0;
  for (const row of rows) {
    if (row.status !== "pending" && row.status !== "running") {
      doneCount += 1;
    }
  }
  return `vet: ${doneCount}/${rows.length} checks (${formatDuration(elapsedMs)})`;
}

function formatTtyRow({
  row,
  currentNs,
  spinnerIndex,
  maxWidth,
  useColor,
}: {
  readonly row: StepRowState;
  readonly currentNs: number;
  readonly spinnerIndex: number;
  readonly maxWidth: number;
  readonly useColor: boolean;
}): string {
  const glyph = rowGlyph(row.status, spinnerIndex);
  const detail = rowDetail(row, currentNs);
  const plain = `${glyph} ${row.label}  ${detail}`;
  const clamped = clampText(plain, maxWidth);
  if (!useColor) return clamped;
  const color = colorForStatus(row.status);
  if (color === undefined) return clamped;
  return `${color}${clamped}${ANSI_RESET}`;
}

function rowGlyph(status: StepStatus, spinnerIndex: number): string {
  if (status === "running") {
    return SPINNER_FRAMES[spinnerIndex] ?? "▸";
  }
  return statusGlyph(status);
}

function rowDetail(row: StepRowState, currentNs: number): string {
  if (row.status === "pending") return "pending";
  if (row.status === "skipped") return "skipped";
  if (row.status === "running") {
    const startNs = row.startedAtNs ?? currentNs;
    return formatDuration(nsToMs(currentNs - startNs));
  }
  return formatDuration(row.durationMs ?? 0);
}

export function statusGlyph(status: Exclude<StepStatus, "running">): string {
  switch (status) {
    case "pending":
      return "·";
    case "passed":
      return "✓";
    case "failed":
      return "✗";
    case "cancelled":
      return "⊘";
    case "skipped":
      return "·";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

export function formatDuration(ms: number): string {
  const clamped = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const roundedMs = Math.round(clamped);
  if (roundedMs < 1000) {
    return `${roundedMs}ms`;
  }
  if (clamped < 60_000) {
    return `${(clamped / 1000).toFixed(2)}s`;
  }
  const totalSeconds = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = String(totalSeconds % 60).padStart(2, "0");
  return `${mins}m ${secs}s`;
}

function colorForStatus(status: StepStatus): string | undefined {
  switch (status) {
    case "passed":
      return ANSI_GREEN;
    case "failed":
      return ANSI_RED;
    case "cancelled":
      return ANSI_YELLOW;
    case "running":
      return ANSI_CYAN;
    case "pending":
    case "skipped":
      return ANSI_DIM;
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function clampText(text: string, maxWidth: number): string {
  if (text.length <= maxWidth) return text;
  if (maxWidth <= 3) return text.slice(0, maxWidth);
  return `${text.slice(0, maxWidth - 3)}...`;
}

function nsToMs(ns: number): number {
  return ns <= 0 ? 0 : ns / 1_000_000;
}
