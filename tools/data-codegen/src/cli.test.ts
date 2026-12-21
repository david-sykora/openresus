import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { fixtureFiles, identityFormat, rhythmYaml } from "./fixtures.test-support.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { PRESETS_OUTPUT, RHYTHMS_OUTPUT } from "./plan.js";
import { FORMAT_PAGE_PATH } from "./scenario-format-page.js";
import { SCENARIOS_OUTPUT } from "./scenarios.js";

import type { MemorySystem } from "./memory-system.test-support.js";
import type { SystemAccess } from "./system.js";

interface Run {
  readonly code: number;
  readonly output: readonly string[];
  readonly system: MemorySystem;
}

async function run(
  args: readonly string[],
  files: Readonly<Record<string, string>> = fixtureFiles(),
  system: MemorySystem = createMemorySystem(files),
): Promise<Run> {
  const output: string[] = [];
  const code = await runCli({
    args,
    system,
    format: identityFormat,
    formatMarkdown: identityFormat,
    writeOut: (line) => {
      output.push(line);
    },
  });
  return { code, output, system };
}

describe("runCli gen", () => {
  it("writes both generated modules", async () => {
    const result = await run(["gen"]);

    expect(result.code).toBe(0);
    expect(result.output).toEqual([
      `data-codegen: wrote ${RHYTHMS_OUTPUT}`,
      `data-codegen: wrote ${PRESETS_OUTPUT}`,
      `data-codegen: wrote ${SCENARIOS_OUTPUT}`,
      `data-codegen: wrote ${FORMAT_PAGE_PATH}`,
    ]);
    expect(result.system.files.get(RHYTHMS_OUTPUT)).toContain("RHYTHM_DATA");
    expect(result.system.files.get(PRESETS_OUTPUT)).toContain("PRESET_DATA");
    expect(result.system.files.get(SCENARIOS_OUTPUT)).toContain("BUILTIN_SCENARIOS");
  });

  it("writes nothing and exits with 1 when the data has problems", async () => {
    const files = {
      ...fixtureFiles(),
      "packages/physiology/data/rhythms/sinus.yaml": rhythmYaml("sinus", "physiology.rhythm.gone"),
    };

    const result = await run(["gen"], files);

    expect(result.code).toBe(1);
    expect(result.output.at(-1)).toBe("data-codegen: 2 problem(s)");
    expect(result.system.files.has(RHYTHMS_OUTPUT)).toBe(false);
  });
});

describe("runCli check", () => {
  async function generatedFiles(): Promise<Record<string, string>> {
    const generated = await run(["gen"]);
    return Object.fromEntries(generated.system.files);
  }

  it("is clean when the generated modules are current", async () => {
    const result = await run(["check"], await generatedFiles());

    expect(result.code).toBe(0);
    expect(result.output).toEqual([
      "data-codegen: clean (1 rhythm(s), 1 preset(s), 1 scenario(s))",
    ]);
  });

  it("fails on a stale generated module", async () => {
    const files = { ...(await generatedFiles()), [RHYTHMS_OUTPUT]: "// edited by hand\n" };

    const result = await run(["check"], files);

    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      `data-codegen: ${RHYTHMS_OUTPUT}: stale; run \`pnpm data:gen\``,
      "data-codegen: 1 problem(s)",
    ]);
  });

  it("fails when the data changed and the modules were not regenerated", async () => {
    const files = {
      ...(await generatedFiles()),
      "packages/physiology/data/presets/quick.yaml":
        "- id: normal\n  labelKey: physiology.preset.normal\n  vitals: { hr: 81 }\n",
    };

    const result = await run(["check"], files);

    expect(result.code).toBe(1);
    expect(result.output[0]).toContain(`${PRESETS_OUTPUT}: stale`);
  });

  it("fails on a missing generated module", async () => {
    const result = await run(["check"]);

    expect(result.code).toBe(1);
    expect(result.output.slice(0, 2)).toEqual([
      `data-codegen: ${RHYTHMS_OUTPUT}: missing; run \`pnpm data:gen\``,
      `data-codegen: ${PRESETS_OUTPUT}: missing; run \`pnpm data:gen\``,
    ]);
  });

  it("fails on an unknown label key even when the modules are current", async () => {
    const files = {
      ...(await generatedFiles()),
      "packages/i18n/locales/en/physiology.json": JSON.stringify({ rhythm: {}, preset: {} }),
    };

    const result = await run(["check"], files);

    expect(result.code).toBe(1);
    expect(result.output[0]).toContain("no message for label key 'physiology.rhythm.sinus'");
  });
});

describe("runCli usage", () => {
  it.each([[[]], [["build"]], [["gen", "extra"]], [["check", "--fix"]]])(
    "answers %j with the usage text and exit code 2",
    async (args) => {
      const result = await run(args);

      expect(result.code).toBe(2);
      expect(result.output).toEqual(["data-codegen: Usage: data-codegen gen|check"]);
    },
  );

  it("rethrows an unexpected failure of the file system", async () => {
    const broken: SystemAccess = {
      ...createMemorySystem({}),
      listFiles: () => {
        throw new Error("disk failure");
      },
    };

    await expect(
      runCli({
        args: ["check"],
        system: broken,
        format: identityFormat,
        formatMarkdown: identityFormat,
        writeOut: () => undefined,
      }),
    ).rejects.toThrow("disk failure");
  });
});
