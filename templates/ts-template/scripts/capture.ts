import { startStreamCapture } from "./stream-capture.ts";

export type CoverageTarget = {
  readonly lcovPath: string;
  readonly sourceGlob: string;
  readonly excludePatterns: readonly string[];
  readonly extraFiles: readonly string[];
};

export type CommandSpec = {
  readonly argv: readonly string[];
  readonly env?: Readonly<Record<string, string | undefined>>;
};

export type InterruptSignal = "SIGINT" | "SIGTERM";

export type CaptureOptions = {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly signal?: AbortSignal;
  readonly interruptSignal?: InterruptSignal;
  readonly killTimeoutMs?: number | null;
};

export type CaptureResult =
  | {
      readonly kind: "exited";
      readonly exitCode: number;
      readonly stdout: string;
      readonly stderr: string;
      readonly durationMs: number;
    }
  | {
      readonly kind: "aborted";
      readonly exitCode: number;
      readonly stdout: string;
      readonly stderr: string;
      readonly durationMs: number;
    }
  | {
      readonly kind: "spawn-error";
      readonly exitCode: 127;
      readonly message: string;
      readonly durationMs: number;
    };

export type StepOutcome =
  | { readonly kind: "passed" }
  | {
      readonly kind: "failed";
      readonly exitCode: number;
      readonly stdout: string;
      readonly stderr: string;
    }
  | {
      readonly kind: "cancelled";
      readonly stdout: string;
      readonly stderr: string;
    };

export const COVERAGE_TARGET: CoverageTarget = {
  lcovPath: "coverage/lcov.info",
  sourceGlob: "src/**/*.ts",
  excludePatterns: ["**/*.test.ts", "src/client-browser.ts"],
  extraFiles: ["config.ts"],
};

export const COVERAGE_TEST_COMMAND: CommandSpec = {
  argv: ["bun", "test", "--coverage", "--coverage-reporter=lcov"],
  env: { AGENT: "1" },
};

export const CRAP4TS_COMMAND: CommandSpec = {
  argv: [
    "crap4ts",
    "-c",
    COVERAGE_TARGET.lcovPath,
    "-f",
    "lcov",
    "--include",
    COVERAGE_TARGET.sourceGlob,
    "--exclude",
    `{${COVERAGE_TARGET.excludePatterns.join(",")}}`,
    "--quiet",
  ],
};

const ABORT_DRAIN_TIMEOUT_MS = 250;
const DEFAULT_KILL_TIMEOUT_MS = 3000;

if (import.meta.main && process.argv[2] === "crap4ts") {
  await runCrap4tsStandalone();
}

async function runCrap4tsStandalone(): Promise<void> {
  const testOutcome = await runCoverageTests();
  if (testOutcome.kind !== "passed") {
    reportStandaloneFailure("crap4ts: coverage", testOutcome);
    process.exit(standaloneExitCode(testOutcome));
  }
  const crapOutcome = await runCrap4ts();
  if (crapOutcome.kind !== "passed") {
    reportStandaloneFailure("crap4ts: score", crapOutcome);
    process.exit(standaloneExitCode(crapOutcome));
  }
}

export async function runCoverageTests(
  signal?: AbortSignal,
): Promise<StepOutcome> {
  return runCommandStep(COVERAGE_TEST_COMMAND.argv, {
    env: COVERAGE_TEST_COMMAND.env,
    signal,
  });
}

export async function runCrap4ts(signal?: AbortSignal): Promise<StepOutcome> {
  return runCommandStep(CRAP4TS_COMMAND.argv, { signal });
}

export async function runCommandStep(
  argv: readonly string[],
  options: CaptureOptions = {},
): Promise<StepOutcome> {
  const result = await capture(argv, options);
  return toStepOutcome(result);
}

export async function capture(
  argv: readonly string[],
  options: CaptureOptions = {},
): Promise<CaptureResult> {
  const interruptSignal = options.interruptSignal ?? "SIGTERM";
  if (options.signal?.aborted) {
    return {
      kind: "aborted",
      exitCode: defaultAbortExitCode(interruptSignal),
      stdout: "",
      stderr: "",
      durationMs: 0,
    };
  }

  const startNs = Bun.nanoseconds();
  let proc: ReturnType<typeof Bun.spawn>;
  try {
    proc = Bun.spawn([...argv], {
      stdout: "pipe",
      stderr: "pipe",
      detached: true,
      env: buildSpawnEnv(options.env),
    });
  } catch (err) {
    return {
      kind: "spawn-error",
      exitCode: 127,
      message: err instanceof Error ? err.message : String(err),
      durationMs: elapsedMs(startNs),
    };
  }

  const killTimeoutMs =
    options.killTimeoutMs === undefined
      ? DEFAULT_KILL_TIMEOUT_MS
      : options.killTimeoutMs;

  let wasAborted = false;
  let killTimer: ReturnType<typeof setTimeout> | undefined;
  const stdoutCapture = startStreamCapture(proc.stdout, () => wasAborted);
  const stderrCapture = startStreamCapture(proc.stderr, () => wasAborted);

  const onAbort = () => {
    wasAborted = true;
    signalProcessGroup(proc, interruptSignal);
    if (killTimeoutMs !== null) {
      killTimer = setTimeout(() => {
        signalProcessGroup(proc, "SIGKILL");
      }, killTimeoutMs);
    }
  };
  options.signal?.addEventListener("abort", onAbort, { once: true });

  const exitCode = await proc.exited;
  if (killTimer !== undefined) clearTimeout(killTimer);
  options.signal?.removeEventListener("abort", onAbort);

  // Bounded post-exit drain prevents leaked grandchild FDs from hanging an aborted step.
  const drainTimeoutMs = wasAborted ? ABORT_DRAIN_TIMEOUT_MS : null;
  const [stdout, stderr] = await Promise.all([
    stdoutCapture.wait(drainTimeoutMs),
    stderrCapture.wait(drainTimeoutMs),
  ]);
  const durationMs = elapsedMs(startNs);

  if (wasAborted) {
    return {
      kind: "aborted",
      exitCode,
      stdout,
      stderr,
      durationMs,
    };
  }

  return {
    kind: "exited",
    exitCode,
    stdout,
    stderr,
    durationMs,
  };
}

function reportStandaloneFailure(
  label: string,
  outcome: Exclude<StepOutcome, { readonly kind: "passed" }>,
): void {
  const exitCode = standaloneExitCode(outcome);
  process.stderr.write(`${label} failed (exit ${exitCode})\n`);
  if (outcome.stdout.length > 0) process.stdout.write(outcome.stdout);
  if (outcome.stderr.length > 0) process.stderr.write(outcome.stderr);
}

function standaloneExitCode(
  outcome: Exclude<StepOutcome, { readonly kind: "passed" }>,
): number {
  return outcome.kind === "failed" ? outcome.exitCode : 130;
}

function toStepOutcome(result: CaptureResult): StepOutcome {
  if (result.kind === "aborted") {
    return {
      kind: "cancelled",
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }
  if (result.kind === "spawn-error") {
    return {
      kind: "failed",
      exitCode: result.exitCode,
      stdout: "",
      stderr: `${result.message}\n`,
    };
  }
  if (result.exitCode === 0) {
    return { kind: "passed" };
  }
  return {
    kind: "failed",
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function signalProcessGroup(
  proc: ReturnType<typeof Bun.spawn>,
  signal: InterruptSignal | "SIGKILL",
): void {
  try {
    process.kill(-proc.pid, signal);
  } catch (groupErr) {
    if (!isEsrchError(groupErr)) throw groupErr;
    try {
      proc.kill(signal);
    } catch (procErr) {
      if (!isEsrchError(procErr)) throw procErr;
    }
  }
}

function isEsrchError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === "ESRCH"
  );
}

function defaultAbortExitCode(signal: InterruptSignal): number {
  return signal === "SIGINT" ? 130 : 143;
}

function buildSpawnEnv(
  overrides?: Readonly<Record<string, string | undefined>>,
): Record<string, string | undefined> {
  const merged: Record<string, string | undefined> = {
    ...process.env,
    ...overrides,
  };
  if (overrides?.PATH === undefined) {
    const localBin = `${process.cwd()}/node_modules/.bin`;
    const currentPath = merged.PATH ?? "";
    if (!currentPath.split(":").includes(localBin)) {
      merged.PATH =
        currentPath.length > 0 ? `${localBin}:${currentPath}` : localBin;
    }
  }
  return merged;
}

function elapsedMs(startNs: number): number {
  return (Bun.nanoseconds() - startNs) / 1_000_000;
}
