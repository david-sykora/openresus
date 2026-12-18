import { execFileSync } from "node:child_process";

import { format, resolveConfig } from "prettier";
import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { ENTRY_PLAN } from "./entry-plan.js";
import { KEY_USAGE_PLAN } from "./key-usage-plan.js";
import { createSystemAccess } from "./system.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

async function runInRepository(command: string): Promise<readonly string[]> {
  const options =
    (await resolveConfig(`${repositoryRoot}/package.json`, { editorconfig: true })) ?? {};
  const output: string[] = [];
  const code = await runCli({
    args: [command],
    entryPlan: ENTRY_PLAN,
    keyUsage: KEY_USAGE_PLAN,
    system: createSystemAccess(repositoryRoot),
    format: (source: string): Promise<string> =>
      format(source, { ...options, parser: "typescript" }),
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return [String(code), ...output];
}

/** Tests that start processes or scan the whole repository can be slow on a loaded machine with coverage (vitest default: 5 s). */
const PROCESS_TIMEOUT_MS = 60_000;

describe("repository catalogues", { timeout: PROCESS_TIMEOUT_MS }, () => {
  it("passes i18n:check on this repository, so the generated file is fresh", async () => {
    const [code, ...output] = await runInRepository("check");
    expect({ code, output: output.join("\n") }).toMatchObject({ code: "0" });
    expect(output.at(-1)).toMatch(/^i18n-codegen: clean \(\d+ locale\(s\), \d+ key\(s\)\)$/);
  });
});
