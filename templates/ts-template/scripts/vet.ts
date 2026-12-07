import { runCommandStep, runCoverageTests, runCrap4ts } from "./capture.ts";
import { checkCoverageThreshold } from "./coverage-threshold.ts";
import type { GateStep } from "./gate-plan.ts";
import { runGate } from "./gate-runner.ts";
import { createReporter } from "./reporter.ts";

export type ConcurrentVetStepId =
  | "fmt"
  | "audit"
  | "typecheck"
  | "lint"
  | "rule-validator"
  | "stepdown"
  | "test"
  | "coverage-threshold"
  | "crap4ts";

export type ExclusiveVetStepId = "mutate4ts";

export type VetCliCommand =
  | { readonly kind: "run"; readonly quiet: boolean }
  | { readonly kind: "help" }
  | { readonly kind: "error"; readonly message: string };

export const VET_USAGE = "Usage: bun run vet [--quiet | -q] [--help | -h]\n";

export const VET_STEPS = [
  {
    kind: "concurrent",
    id: "fmt",
    label: "fmt",
    after: [],
    run: (signal) => runCommandStep(["bun", "run", "fmt:check"], { signal }),
  },
  {
    kind: "concurrent",
    id: "audit",
    label: "audit",
    after: [],
    run: (signal) => runCommandStep(["bun", "audit"], { signal }),
  },
  {
    kind: "concurrent",
    id: "typecheck",
    label: "typecheck",
    after: [],
    run: (signal) => runCommandStep(["bun", "run", "typecheck"], { signal }),
  },
  {
    kind: "concurrent",
    id: "lint",
    label: "lint",
    after: [],
    run: (signal) => runCommandStep(["bun", "run", "lint"], { signal }),
  },
  {
    kind: "concurrent",
    id: "rule-validator",
    label: "rule-validator",
    after: [],
    run: (signal) =>
      runCommandStep(["bun", "run", "rule-validator"], { signal }),
  },
  {
    kind: "concurrent",
    id: "stepdown",
    label: "stepdown",
    after: [],
    run: (signal) => runCommandStep(["bun", "run", "stepdown"], { signal }),
  },
  {
    kind: "concurrent",
    id: "test",
    label: "test",
    after: [],
    run: (signal) => runCoverageTests(signal),
  },
  {
    kind: "concurrent",
    id: "coverage-threshold",
    label: "coverage-threshold",
    after: ["test"],
    run: (signal) => checkCoverageThreshold(signal),
  },
  {
    kind: "concurrent",
    id: "crap4ts",
    label: "crap4ts",
    after: ["test"],
    run: (signal) => runCrap4ts(signal),
  },
  {
    kind: "exclusive",
    id: "mutate4ts",
    label: "mutate4ts",
    run: (signal) =>
      runCommandStep(["bun", "run", "mutate4ts"], {
        signal,
        interruptSignal: "SIGINT",
        killTimeoutMs: null,
      }),
  },
] satisfies readonly GateStep<ConcurrentVetStepId, ExclusiveVetStepId>[];

if (import.meta.main) {
  await main();
}

async function main(): Promise<void> {
  const command = parseVetArgs(process.argv.slice(2));
  if (command.kind === "help") {
    process.stdout.write(VET_USAGE);
    process.exitCode = 0;
    return;
  }
  if (command.kind === "error") {
    process.stderr.write(`${command.message}\n${VET_USAGE}`);
    process.exitCode = 2;
    return;
  }

  const reporter = createReporter({
    mode: command.quiet ? "quiet" : "auto",
    stream: process.stderr,
    stdout: process.stdout,
    env: process.env,
  });
  const controller = new AbortController();
  const signalGuard = attachOsSignals(controller);

  try {
    const outcome = await runGate(VET_STEPS, {
      signal: controller.signal,
      onEvent: reporter.onEvent,
    });
    process.exitCode = signalGuard.terminationCode() ?? outcome.exitCode;
  } finally {
    signalGuard.detach();
    reporter.dispose();
  }
}

export function parseVetArgs(argv: readonly string[]): VetCliCommand {
  let quiet = false;
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      return { kind: "help" };
    }
    if (arg === "--quiet" || arg === "-q") {
      quiet = true;
      continue;
    }
    return { kind: "error", message: `unknown argument: ${arg}` };
  }
  return { kind: "run", quiet };
}

function attachOsSignals(controller: AbortController): {
  readonly detach: () => void;
  readonly terminationCode: () => number | undefined;
} {
  let code: number | undefined;
  const handleSignal = (exitCode: number) => () => {
    if (code !== undefined) return;
    code = exitCode;
    controller.abort();
  };
  const onSigint = handleSignal(130);
  const onSigterm = handleSignal(143);
  process.on("SIGINT", onSigint);
  process.on("SIGTERM", onSigterm);

  return {
    detach: () => {
      process.off("SIGINT", onSigint);
      process.off("SIGTERM", onSigterm);
    },
    terminationCode: () => code,
  };
}
