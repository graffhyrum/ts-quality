// Fail-closed classification of `gh release view` for draft-releases.

export type ReleaseLookup = "exists" | "absent" | "error";

/** Classifies `gh release view`: only the exact not-found message means absent; auth, network,
 * and rate-limit failures are errors so callers fail closed. */
export function classifyReleaseLookup(
  exitCode: number,
  stderr: string,
): ReleaseLookup {
  if (exitCode === 0) return "exists";
  return stderr.trim() === "release not found" ? "absent" : "error";
}
