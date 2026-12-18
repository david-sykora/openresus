import { describe, expect, it } from "vitest";

import { CHANNEL_ASSET_DIRECTORY } from "./channel-figures.js";
import { channelGoldens } from "./channel-golden.js";
import { runChannelsCli } from "./channels-cli.js";
import { createMemorySystem } from "./memory-system.test-support.js";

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
  const code = await runChannelsCli({
    args,
    system,
    format: (source) => Promise.resolve(`${source}\n`),
    writeOut: (line) => {
      output.push(line);
    },
  });
  return { code, output, system };
}

/** Time allowed to draw all strips; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 60_000;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];
const GOLDEN_FILE_COUNT = 8;

function textFilesOf(system: MemorySystem): Record<string, string> {
  return Object.fromEntries(
    [...system.files].flatMap(([path, content]): readonly (readonly [string, string])[] =>
      typeof content === "string" ? [[path, content]] : [],
    ),
  );
}

describe("render command of the channels", () => {
  it(
    "writes the five strips as PNG files into the folder of the set",
    async () => {
      const result = await run(["render"]);
      const written = [...result.system.files.keys()];

      expect(result.code).toBe(0);
      expect(written).toHaveLength(5);
      expect(written.every((path) => path.startsWith(`${CHANNEL_ASSET_DIRECTORY}/`))).toBe(true);
      for (const content of result.system.files.values()) {
        expect(typeof content === "string" ? [] : Array.from(content).slice(0, 4)).toEqual(
          PNG_SIGNATURE,
        );
      }
    },
    SLOW_TEST_MS,
  );

  it(
    "reports each file with its size",
    async () => {
      const result = await run(["render"]);

      expect(result.output).toHaveLength(5);
      expect(result.output.at(0)).toMatch(
        /^waveform-render: wrote docs\/figures\/channels\/normal\.png \(\d+ bytes\)$/u,
      );
    },
    SLOW_TEST_MS,
  );
});

describe("golden command of the channels", () => {
  it("writes one formatted file for every case of the three channels", async () => {
    const result = await run(["golden"]);

    expect(result.code).toBe(0);
    expect(result.system.files.size).toBe(GOLDEN_FILE_COUNT);
    expect(result.output).toHaveLength(GOLDEN_FILE_COUNT);
    for (const content of result.system.files.values()) {
      expect(String(content).endsWith("}\n")).toBe(true);
    }
    for (const golden of channelGoldens()) {
      for (const path of golden.planFiles().keys()) {
        expect(result.system.files.has(path)).toBe(true);
      }
    }
  });

  it("writes files that the check then accepts", async () => {
    const written = await run(["golden"]);

    const checked = await run(["golden-check"], textFilesOf(written.system));

    expect(checked.code).toBe(0);
    expect(checked.output).toEqual(["waveform-render: channel golden files are current"]);
  });
});

describe("golden-check command of the channels", () => {
  it("exits with 1 and names every missing file", async () => {
    const result = await run(["golden-check"]);

    expect(result.code).toBe(1);
    expect(result.output).toHaveLength(GOLDEN_FILE_COUNT + 1);
    expect(result.output.at(0)).toContain("missing");
    expect(result.output.at(-1)).toBe(
      `waveform-render: ${String(GOLDEN_FILE_COUNT)} channel problem(s)`,
    );
    expect(result.system.files.size).toBe(0);
  });

  it("exits with 1 for a drifted file and 0 once it is written again", async () => {
    const golden = await run(["golden"]);
    const written = textFilesOf(golden.system);
    const path = "packages/waveforms/src/pleth/golden/normal.json";
    const text = String(golden.system.files.get(path));
    const drifted = text.replace('"samples":[', '"samples":[1000,');

    const broken = await run(["golden-check"], { ...written, [path]: drifted });
    const fixed = await run(["golden-check"], written);

    expect(broken.code).toBe(1);
    expect(broken.output.at(0)).toContain("differs from the generator");
    expect(fixed.code).toBe(0);
  });
});

describe("orphan golden files of the channels", () => {
  it("exits with 1 and names a golden file that no case writes", async () => {
    const golden = await run(["golden"]);
    const orphan = "packages/waveforms/src/capnogram/golden/removed-case.json";

    const checked = await run(["golden-check"], {
      ...textFilesOf(golden.system),
      [orphan]: "{}",
    });

    expect(checked.code).toBe(1);
    expect(checked.output).toEqual([
      `waveform-render: ${orphan}: not in the plan; delete it (its rhythm or case is gone), or add it to the plan and run \`pnpm waveforms:golden\``,
      "waveform-render: 1 channel problem(s)",
    ]);
  });
});

describe("usage of the channels command", () => {
  it.each([[[]], [["unknown"]], [["render", "extra"]], [["golden", "--x"]]])(
    "exits with 2 and writes nothing for %j",
    async (args) => {
      const result = await run(args);

      expect(result.code).toBe(2);
      expect(result.output).toEqual([]);
      expect(result.system.files.size).toBe(0);
    },
  );
});
