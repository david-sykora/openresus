import { describe, expect, it } from "vitest";

import { figureSets } from "./figure-sets.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { runAll } from "./run-all.js";

import type { MemorySystem } from "./memory-system.test-support.js";

interface Run {
  readonly code: number;
  readonly output: readonly string[];
  readonly system: MemorySystem;
}

async function run(
  args: readonly string[],
  files: Readonly<Record<string, string>> = {},
): Promise<Run> {
  const output: string[] = [];
  const system = createMemorySystem(files);
  const code = await runAll({
    args,
    system,
    format: (source) => Promise.resolve(`${source}\n`),
    writeOut: (line) => {
      output.push(line);
    },
  });
  return { code, output, system };
}

function textFilesOf(system: MemorySystem): Record<string, string> {
  return Object.fromEntries(
    [...system.files].flatMap(([path, content]): readonly (readonly [string, string])[] =>
      typeof content === "string" ? [[path, content]] : [],
    ),
  );
}

/** An empty file in the place of every planned figure: the check compares the folders by name only. */
function figurePlaceholders(): Record<string, string> {
  return Object.fromEntries(
    figureSets().flatMap((set) =>
      set.figures.map((figure) => [`${set.directory}/${figure.fileName}`, ""] as const),
    ),
  );
}

/** Time allowed to draw all strips; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 60_000;

const ECG_GOLDEN_PREFIX = "packages/waveforms/src/ecg/golden/";
const CHANNEL_GOLDEN_PREFIXES = [
  "packages/waveforms/src/pleth/golden/",
  "packages/waveforms/src/capnogram/golden/",
];

function startsWithAny(path: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => path.startsWith(prefix));
}

describe("all commands", () => {
  it(
    "renders the strips of the ECG and of the channels",
    async () => {
      const result = await run(["render"]);
      const paths = [...result.system.files.keys()];

      expect(result.code).toBe(0);
      expect(paths.some((path) => path.startsWith("docs/figures/lead-ii/"))).toBe(true);
      expect(paths.filter((path) => path.startsWith("docs/figures/channels/"))).toHaveLength(5);
    },
    SLOW_TEST_MS,
  );

  it("writes the golden files of the ECG and of the channels, which the check then accepts", async () => {
    const written = await run(["golden"]);
    const paths = [...written.system.files.keys()];

    const checked = await run(["golden-check"], {
      ...textFilesOf(written.system),
      ...figurePlaceholders(),
    });

    expect(paths.filter((path) => path.startsWith(ECG_GOLDEN_PREFIX))).toHaveLength(23);
    expect(paths.filter((path) => startsWithAny(path, CHANNEL_GOLDEN_PREFIXES))).toHaveLength(8);
    expect(checked.code).toBe(0);
    expect(checked.output).toEqual([
      "waveform-render: golden files are current, figure folders are complete",
      "waveform-render: channel golden files are current",
    ]);
  });

  it("fails when only the channel golden files are missing", async () => {
    const written = await run(["golden"]);
    const onlyEcg = {
      ...Object.fromEntries(
        Object.entries(textFilesOf(written.system)).filter(([path]) =>
          path.startsWith(ECG_GOLDEN_PREFIX),
        ),
      ),
      ...figurePlaceholders(),
    };

    const checked = await run(["golden-check"], onlyEcg);

    expect(checked.code).toBe(1);
    expect(checked.output.at(-1)).toBe("waveform-render: 8 channel problem(s)");
  });

  it("fails when only the ECG golden files are missing", async () => {
    const written = await run(["golden"]);
    const onlyChannels = {
      ...Object.fromEntries(
        Object.entries(textFilesOf(written.system)).filter(([path]) =>
          startsWithAny(path, CHANNEL_GOLDEN_PREFIXES),
        ),
      ),
      ...figurePlaceholders(),
    };

    const checked = await run(["golden-check"], onlyChannels);

    expect(checked.code).toBe(1);
    expect(checked.output.at(-1)).toBe("waveform-render: channel golden files are current");
  });

  it("prints the usage once and exits with 2 for an unknown command", async () => {
    const result = await run(["unknown"]);

    expect(result.code).toBe(2);
    expect(result.output).toEqual([
      "waveform-render: Usage: waveform-render render|golden|golden-check|figures [<set>...]|twelve-lead --out <dir> --rhythm <id>... [--preset <id> ...]|bench",
    ]);
    expect(result.system.files.size).toBe(0);
  });
});
