// Packs every tool package and checks the tarball is ready for the public npm registry.
// Usage: bun run check:npm
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { mustRun } from "./lib/run.ts";
import { tarballName } from "./lib/workspace.ts";

type Manifest = {
  readonly name: string;
  readonly version: string;
  readonly private?: boolean;
  readonly description?: string;
  readonly license?: string;
  readonly repository?: unknown;
  readonly publishConfig?: {
    readonly registry?: string;
    readonly access?: string;
  };
  readonly bin?: Readonly<Record<string, string>>;
  readonly main?: string;
  readonly types?: string;
  readonly exports?: Readonly<Record<string, string>>;
  readonly files?: readonly string[];
};

const problems: string[] = [];
const glob = new Bun.Glob("packages/*/package.json");
const dirs = [...glob.scanSync({ cwd: "." })]
  .map((file) => path.dirname(file))
  .sort();
const out = mkdtempSync(path.join(tmpdir(), "ts-quality-npm-check-"));

try {
  for (const dir of dirs) {
    const manifest: Manifest = await Bun.file(
      path.join(dir, "package.json"),
    ).json();
    const label = `${dir} (${manifest.name})`;
    const local: string[] = [];

    if (!manifest.name.startsWith("@graffhyrum/"))
      local.push("name is not in the @graffhyrum scope");
    if (manifest.private) local.push("private is true");
    if (!manifest.description) local.push("missing description");
    if (manifest.license !== "MIT") local.push("license is not MIT");
    if (!manifest.repository) local.push("missing repository");
    if (manifest.publishConfig?.registry !== "https://registry.npmjs.org")
      local.push("publishConfig.registry is not the npm registry");
    if (manifest.publishConfig?.access !== "public")
      local.push("publishConfig.access is not public");
    for (const [bin, target] of Object.entries(manifest.bin ?? {})) {
      if (!existsSync(path.join(dir, target)))
        local.push(`bin ${bin} target is missing: ${target}`);
    }

    const tarball = tarballName(manifest.name, manifest.version);
    await mustRun(["bun", "pm", "pack", "--destination", out, "--quiet"], {
      cwd: dir,
    });
    const tarPath = path.join(out, tarball);
    if (!existsSync(tarPath)) {
      local.push(`pack did not produce ${tarball}`);
    } else {
      const packed: Manifest = JSON.parse(
        await mustRun(["tar", "-xOzf", tarPath, "package/package.json"], {
          capture: true,
        }),
      );
      const files = (await mustRun(["tar", "-tzf", tarPath], { capture: true }))
        .split("\n")
        .filter(Boolean);
      if (packed.name !== manifest.name || packed.version !== manifest.version)
        local.push("packed name or version does not match the manifest");
      if (packed.private) local.push("packed manifest is private");
      if (
        packed.publishConfig?.registry !== "https://registry.npmjs.org" ||
        packed.publishConfig?.access !== "public"
      )
        local.push("packed publishConfig is not public npm");
      if (!files.includes("package/README.md"))
        local.push("no README in tarball");
      if (!files.includes("package/LICENSE"))
        local.push("no LICENSE in tarball");
      const entryTargets = [
        ...Object.values(manifest.bin ?? {}),
        ...Object.values(manifest.exports ?? {}),
      ];
      if (manifest.main) entryTargets.push(manifest.main);
      if (manifest.types) entryTargets.push(manifest.types);
      for (const target of entryTargets) {
        const expected = `package/${target.replace(/^\.\//, "")}`;
        if (!files.includes(expected))
          local.push(`no entry target in tarball: ${target}`);
      }
    }

    if (local.length > 0) problems.push(`${label}: ${local.join("; ")}`);
    else
      console.log(`check-npm-publish: ${manifest.name} ${manifest.version} ok`);
  }

  const config = await Bun.file(".changeset/config.json").json();
  if (config.access !== "public")
    problems.push(".changeset/config.json: access is not public");

  if (readdirSync(out).length === 0) problems.push("no tarballs were produced");
} finally {
  rmSync(out, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`check-npm-publish: FAILED\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("check-npm-publish: ok");
