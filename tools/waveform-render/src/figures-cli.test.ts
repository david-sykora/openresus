import { describe, expect, it } from "vitest";

import { figureSets } from "./figure-sets.js";
import { runFiguresCli } from "./figures-cli.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { decodePng, imageFingerprint } from "./png-decoder.js";
import { runAll } from "./run-all.js";

import type { MemorySystem } from "./memory-system.test-support.js";

interface Run {
  readonly code: number | undefined;
  readonly output: readonly string[];
  readonly system: MemorySystem;
}

/** Time allowed to draw every figure; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 180_000;

const USAGE_LINE =
  "waveform-render: Usage: waveform-render figures [<set>...] (sets: lead-ii, channels, twelve-lead-supraventricular, twelve-lead-ventricular, twelve-lead-continuous, twelve-lead-acs)";

function run(args: readonly string[], files: Readonly<Record<string, string>> = {}): Run {
  const output: string[] = [];
  const system = createMemorySystem(files);
  const code = runFiguresCli({
    args,
    system,
    format: (source) => Promise.resolve(source),
    writeOut: (line) => {
      output.push(line);
    },
  });
  return { code, output, system };
}

function bytesOf(system: MemorySystem, path: string): Uint8Array {
  const content = system.files.get(path);
  return typeof content === "string" || content === undefined ? new Uint8Array(0) : content;
}

describe("figures command", () => {
  it(
    "writes every figure of every set of the table, and nothing else",
    async () => {
      const output: string[] = [];
      const system = createMemorySystem({});

      const code = await runAll({
        args: ["figures"],
        system,
        format: (source) => Promise.resolve(source),
        writeOut: (line) => {
          output.push(line);
        },
      });

      const planned = figureSets().flatMap((set) =>
        set.figures.map((figure) => `${set.directory}/${figure.fileName}`),
      );
      expect(code).toBe(0);
      expect([...system.files.keys()]).toEqual(planned);
      expect(output).toHaveLength(planned.length);
    },
    SLOW_TEST_MS,
  );

  it(
    "writes only the sets named, as PNG files with the pixels of the table",
    () => {
      const result = run(["figures", "channels", "twelve-lead-ventricular"]);
      const sets = figureSets().filter((set) =>
        ["docs/figures/channels", "docs/figures/twelve-lead-ventricular"].includes(set.directory),
      );

      expect(result.code).toBe(0);
      expect([...result.system.files.keys()]).toHaveLength(11);
      for (const set of sets) {
        for (const figure of set.figures) {
          const path = `${set.directory}/${figure.fileName}`;
          expect(imageFingerprint(decodePng(bytesOf(result.system, path))), path).toBe(
            imageFingerprint(figure.draw()),
          );
        }
      }
      expect(result.output.at(0)).toMatch(
        /^waveform-render: wrote docs\/figures\/channels\/normal\.png \(\d+ bytes\)$/u,
      );
    },
    SLOW_TEST_MS,
  );

  it(
    "exits with 1 and names a file of a written folder that the table does not plan",
    () => {
      const result = run(["figures", "channels"], { "docs/figures/channels/old.png": "" });

      expect(result.code).toBe(1);
      expect(result.output.at(-1)).toBe(
        "waveform-render: docs/figures/channels/old.png: not in the plan; delete it, or add it to the table of figure-sets.ts and run `pnpm waveforms:figures`",
      );
      expect(result.system.files.has("docs/figures/channels/old.png")).toBe(true);
    },
    SLOW_TEST_MS,
  );

  it.each([
    [["figures", "stage-layout"]],
    [["figures", "docs/figures/twelve-lead-acs"]],
    [["figures", "--all"]],
  ])("exits with 2, prints the usage and writes nothing for %j", (args) => {
    const result = run(args);

    expect(result.code).toBe(2);
    expect(result.output).toEqual([USAGE_LINE]);
    expect(result.system.files.size).toBe(0);
  });

  it("leaves every other command to the other runners", () => {
    expect(run(["render"]).code).toBeUndefined();
    expect(run([]).code).toBeUndefined();
  });
});
