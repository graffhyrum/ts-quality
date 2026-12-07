import type { StepOutcome } from "./capture.ts";
import {
  validateStepGraph,
  type ConcurrentStep,
  type ExclusiveStep,
  type FailedStep,
  type GateEvent,
  type GateOutcome,
  type GateStep,
  type StepReport,
  type StepTerminalStatus,
} from "./gate-plan.ts";

export type RunGateOptions = {
  readonly signal?: AbortSignal;
  readonly onEvent?: (event: GateEvent) => void;
  readonly nowNs?: () => number;
};

type ExecutedStepReport = Omit<StepReport, "status"> & {
  readonly status: Exclude<StepTerminalStatus, "skipped">;
};

type StepExecutionResult = {
  readonly report: ExecutedStepReport;
  readonly failure?: FailedStep;
};

type PhaseContext = {
  readonly signal: AbortSignal | undefined;
  readonly nowNs: () => number;
  readonly emit: (event: GateEvent) => void;
  readonly reportsById: Map<string, StepReport>;
  readonly failures: FailedStep[];
};

export async function runGate<
  TConcurrentId extends string,
  TExclusiveId extends string,
>(
  steps: readonly GateStep<TConcurrentId, TExclusiveId>[],
  options: RunGateOptions = {},
): Promise<GateOutcome> {
  const emit = options.onEvent ?? noopEvent;
  const nowNs = options.nowNs ?? defaultNowNs;

  const validation = validateStepGraph(steps);
  if (!validation.ok) {
    const invalidOutcome: GateOutcome = {
      ok: false,
      reason: "invalid-plan",
      exitCode: 2,
      totalDurationMs: 0,
      steps: [],
      failures: [],
      planError: validation.error,
    };
    emit({ type: "gate:finished", outcome: invalidOutcome });
    return invalidOutcome;
  }

  const gateStartNs = nowNs();
  emit({
    type: "gate:started",
    steps: steps.map((step) => ({
      id: step.id,
      label: step.label,
      kind: step.kind,
    })),
  });

  const reportsById = new Map<string, StepReport>();
  const failures: FailedStep[] = [];

  const concurrentSteps = steps.filter(isConcurrentStep);
  const exclusiveSteps = steps.filter(isExclusiveStep);
  const phaseContext: PhaseContext = {
    signal: options.signal,
    nowNs,
    emit,
    reportsById,
    failures,
  };

  await runConcurrentPhase(concurrentSteps, phaseContext);

  markUnstartedSkipped(concurrentSteps, reportsById, emit);

  const canRunExclusive =
    failures.length === 0 && !(options.signal?.aborted ?? false);

  if (canRunExclusive) {
    await runExclusivePhase(exclusiveSteps, phaseContext);
  } else {
    markUnstartedSkipped(exclusiveSteps, reportsById, emit);
  }

  const orderedReports = collectOrderedReports(steps, reportsById);
  const totalDurationMs = nsToMs(nowNs() - gateStartNs);
  const outcome = buildGateOutcome({
    steps: orderedReports,
    failures,
    aborted: options.signal?.aborted ?? false,
    totalDurationMs,
  });
  emit({ type: "gate:finished", outcome });
  return outcome;
}

async function runConcurrentPhase<TConcurrentId extends string>(
  concurrentSteps: readonly ConcurrentStep<TConcurrentId>[],
  { signal: externalSignal, nowNs, emit, reportsById, failures }: PhaseContext,
): Promise<void> {
  if (concurrentSteps.length === 0) return;

  const phaseController = new AbortController();
  const onExternalAbort = () => {
    phaseController.abort();
  };

  if (externalSignal?.aborted) {
    phaseController.abort();
  } else {
    externalSignal?.addEventListener("abort", onExternalAbort, { once: true });
  }

  const completed = new Set<string>();
  const started = new Set<string>();
  const inFlight = new Set<Promise<void>>();
  let stopScheduling = phaseController.signal.aborted;

  const scheduleReady = () => {
    if (stopScheduling || phaseController.signal.aborted) return;
    for (const step of concurrentSteps) {
      if (started.has(step.id)) continue;
      if (!step.after.every((dep) => completed.has(dep))) continue;

      started.add(step.id);
      emit({
        type: "step:started",
        id: step.id,
        label: step.label,
        kind: "concurrent",
      });

      const task = runSingleStep(step, phaseController.signal, nowNs)
        .then((result) => {
          reportsById.set(step.id, result.report);
          emit({
            type: "step:finished",
            id: step.id,
            label: step.label,
            status: result.report.status,
            durationMs: result.report.durationMs,
          });
          if (result.failure !== undefined) {
            failures.push(result.failure);
            stopScheduling = true;
            phaseController.abort();
          } else if (result.report.status === "passed") {
            completed.add(step.id);
            scheduleReady();
          } else {
            stopScheduling = true;
          }
        })
        .finally(() => {
          inFlight.delete(task);
        });

      inFlight.add(task);
    }
  };

  scheduleReady();
  while (inFlight.size > 0) {
    await Promise.allSettled(inFlight);
  }

  externalSignal?.removeEventListener("abort", onExternalAbort);
}

async function runExclusivePhase<TExclusiveId extends string>(
  exclusiveSteps: readonly ExclusiveStep<TExclusiveId>[],
  { signal: externalSignal, nowNs, emit, reportsById, failures }: PhaseContext,
): Promise<void> {
  const fallbackController = new AbortController();
  const signal = externalSignal ?? fallbackController.signal;
  let halted = false;

  for (const step of exclusiveSteps) {
    if (halted || signal.aborted) {
      reportsById.set(step.id, {
        id: step.id,
        label: step.label,
        status: "skipped",
        durationMs: 0,
      });
      emit({ type: "step:skipped", id: step.id, label: step.label });
      continue;
    }

    emit({
      type: "step:started",
      id: step.id,
      label: step.label,
      kind: "exclusive",
    });

    const result = await runSingleStep(step, signal, nowNs);
    reportsById.set(step.id, result.report);
    emit({
      type: "step:finished",
      id: step.id,
      label: step.label,
      status: result.report.status,
      durationMs: result.report.durationMs,
    });

    if (result.failure !== undefined) {
      failures.push(result.failure);
      halted = true;
    } else if (result.report.status !== "passed") {
      halted = true;
    }
  }
}

async function runSingleStep(
  step: GateStep,
  signal: AbortSignal,
  nowNs: () => number,
): Promise<StepExecutionResult> {
  const startNs = nowNs();
  let outcome: StepOutcome;
  try {
    outcome = await step.run(signal);
  } catch (err) {
    outcome = {
      kind: "failed",
      exitCode: 1,
      stdout: "",
      stderr: `${err instanceof Error ? err.message : String(err)}\n`,
    };
  }
  const durationMs = nsToMs(nowNs() - startNs);

  if (outcome.kind === "passed") {
    return {
      report: {
        id: step.id,
        label: step.label,
        status: "passed",
        durationMs,
      },
    };
  }

  if (outcome.kind === "cancelled") {
    return {
      report: {
        id: step.id,
        label: step.label,
        status: "cancelled",
        durationMs,
      },
    };
  }

  return {
    report: {
      id: step.id,
      label: step.label,
      status: "failed",
      durationMs,
    },
    failure: {
      id: step.id,
      label: step.label,
      exitCode: outcome.exitCode,
      stdout: outcome.stdout,
      stderr: outcome.stderr,
    },
  };
}

function markUnstartedSkipped(
  steps: readonly GateStep[],
  reportsById: Map<string, StepReport>,
  emit: (event: GateEvent) => void,
): void {
  for (const step of steps) {
    if (reportsById.has(step.id)) continue;
    reportsById.set(step.id, {
      id: step.id,
      label: step.label,
      status: "skipped",
      durationMs: 0,
    });
    emit({ type: "step:skipped", id: step.id, label: step.label });
  }
}

function collectOrderedReports(
  steps: readonly GateStep[],
  reportsById: ReadonlyMap<string, StepReport>,
): StepReport[] {
  const reports: StepReport[] = [];
  for (const step of steps) {
    const report = reportsById.get(step.id);
    if (report !== undefined) reports.push(report);
  }
  return reports;
}

function buildGateOutcome({
  steps,
  failures,
  aborted,
  totalDurationMs,
}: {
  readonly steps: readonly StepReport[];
  readonly failures: readonly FailedStep[];
  readonly aborted: boolean;
  readonly totalDurationMs: number;
}): GateOutcome {
  if (aborted) {
    return {
      ok: false,
      reason: "aborted",
      exitCode: 130,
      totalDurationMs,
      steps,
      failures,
    };
  }
  const [firstFailure, ...otherFailures] = failures;
  if (firstFailure !== undefined) {
    return {
      ok: false,
      reason: "step-failed",
      exitCode: firstFailure.exitCode,
      totalDurationMs,
      steps,
      failures: [firstFailure, ...otherFailures],
    };
  }
  return {
    ok: true,
    exitCode: 0,
    totalDurationMs,
    steps,
  };
}

function isConcurrentStep<
  TConcurrentId extends string,
  TExclusiveId extends string,
>(
  step: GateStep<TConcurrentId, TExclusiveId>,
): step is ConcurrentStep<TConcurrentId> {
  return step.kind === "concurrent";
}

function isExclusiveStep<
  TConcurrentId extends string,
  TExclusiveId extends string,
>(
  step: GateStep<TConcurrentId, TExclusiveId>,
): step is ExclusiveStep<TExclusiveId> {
  return step.kind === "exclusive";
}

function nsToMs(ns: number): number {
  return ns <= 0 ? 0 : ns / 1_000_000;
}

function defaultNowNs(): number {
  return Bun.nanoseconds();
}

function noopEvent(): void {}
