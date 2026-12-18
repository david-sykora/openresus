import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { figureSets } from "./figure-sets.js";
import { ASSET_DIRECTORY } from "./figures.js";
import {
  GOLDEN_12_PATHOLOGY_FILES,
  GOLDEN_12_RHYTHM_IDS,
  golden12Path,
  golden12PathologyPath,
} from "./golden-12.js";
import { GoldenFileSchema, goldenPath, planGoldenFiles } from "./golden.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { catalogueRhythms } from "./rhythms.js";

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
  const code = await runCli({
    args,
    system,
    format: (source) => Promise.resolve(`${source}\n`),
    writeOut: (line) => {
      output.push(line);
    },
  });
  return { code, output, system };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

const USAGE_LINE =
  "waveform-render: Usage: waveform-render render|golden|golden-check|figures [<set>...]|twelve-lead --out <dir> --rhythm <id>... [--preset <id> ...]|bench";

/** An empty file in the place of every planned figure: the check compares the folders by name only. */
function figurePlaceholders(): Record<string, string> {
  return Object.fromEntries(
    figureSets().flatMap((set) =>
      set.figures.map((figure) => [`${set.directory}/${figure.fileName}`, ""] as const),
    ),
  );
}

const FIGURE_COUNT = Object.keys(figurePlaceholders()).length;

/** The golden files the generator writes now, as text, with the figure placeholders. */
async function currentFiles(): Promise<Record<string, string>> {
  const written = await run(["golden"]);
  return {
    ...Object.fromEntries(
      [...written.system.files].map(([path, content]) => [path, String(content)]),
    ),
    ...figurePlaceholders(),
  };
}

function bytesOf(system: MemorySystem, path: string): readonly number[] {
  const content = system.files.get(path);
  return typeof content === "string" || content === undefined ? [] : Array.from(content);
}

describe("render command", () => {
  it("writes a PNG for every figure into the asset folder", async () => {
    const result = await run(["render"]);
    const written = [...result.system.files.keys()];

    expect(result.code).toBe(0);
    expect(written.length).toBeGreaterThanOrEqual(catalogueRhythms().length + 5);
    expect(written.every((path) => path.startsWith(`${ASSET_DIRECTORY}/`))).toBe(true);
    expect(written).toContain(`${ASSET_DIRECTORY}/sinus.png`);
    for (const path of written) {
      expect(bytesOf(result.system, path).slice(0, 4)).toEqual(PNG_SIGNATURE);
    }
  });

  it("reports each file with its size", async () => {
    const result = await run(["render"]);

    expect(result.output.at(0)).toMatch(
      /^waveform-render: wrote docs\/figures\/lead-ii\/sinus\.png \(\d+ bytes\)$/u,
    );
    expect(result.output).toHaveLength(result.system.files.size);
  });

  it("writes the same bytes every time", async () => {
    const first = await run(["render"]);
    const second = await run(["render"]);

    expect(bytesOf(second.system, `${ASSET_DIRECTORY}/vf.png`)).toEqual(
      bytesOf(first.system, `${ASSET_DIRECTORY}/vf.png`),
    );
  }, 30_000);
});

describe("golden command", () => {
  it("writes one formatted file per catalogue rhythm", async () => {
    const result = await run(["golden"]);

    expect(result.code).toBe(0);
    expect([...result.system.files.keys()]).toEqual([
      ...catalogueRhythms().map((rhythm) => goldenPath(rhythm.id)),
      ...GOLDEN_12_RHYTHM_IDS.map((id) => golden12Path(id)),
      ...GOLDEN_12_PATHOLOGY_FILES.map((file) => golden12PathologyPath(file)),
    ]);
    expect(String(result.system.files.get(goldenPath("vf"))).endsWith("}\n")).toBe(true);
    expect(result.output).toHaveLength(
      catalogueRhythms().length + GOLDEN_12_RHYTHM_IDS.length + GOLDEN_12_PATHOLOGY_FILES.length,
    );
  });

  it("writes files that the check then accepts", async () => {
    const checked = await run(["golden-check"], await currentFiles());

    expect(checked.code).toBe(0);
    expect(checked.output).toEqual([
      "waveform-render: golden files are current, figure folders are complete",
    ]);
  });
});

describe("golden-check command", () => {
  it("exits with 1 and names every missing file", async () => {
    const result = await run(["golden-check"]);

    expect(result.code).toBe(1);
    const problems =
      catalogueRhythms().length +
      GOLDEN_12_RHYTHM_IDS.length +
      GOLDEN_12_PATHOLOGY_FILES.length +
      FIGURE_COUNT;

    expect(result.output).toHaveLength(problems + 1);
    expect(result.output.at(0)).toContain("missing");
    expect(result.output.at(-1)).toBe(`waveform-render: ${String(problems)} problem(s)`);
  });

  it("exits with 1 for a drifted file", async () => {
    const files = planGoldenFiles();
    const sinus = GoldenFileSchema.parse(JSON.parse(files.get(goldenPath("sinus")) ?? "null"));
    const drifted = { ...sinus, samples: sinus.samples.map((value) => value + 0.1) };

    const result = await run(["golden-check"], {
      ...Object.fromEntries(files),
      ...figurePlaceholders(),
      [goldenPath("sinus")]: JSON.stringify(drifted),
    });

    expect(result.code).toBe(1);
    expect(result.output.at(0)).toContain("differs from the generator");
  });
});

describe("orphan golden files and figures", () => {
  const hint =
    "delete it (its rhythm or case is gone), or add it to the plan and run `pnpm waveforms:golden`";

  it("names a lead II golden file whose rhythm is not in the catalogue", async () => {
    const orphan = "packages/waveforms/src/ecg/golden/removed-rhythm.json";

    const result = await run(["golden-check"], { ...(await currentFiles()), [orphan]: "{}" });

    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      `waveform-render: ${orphan}: not in the plan; ${hint}`,
      "waveform-render: 1 problem(s)",
    ]);
  });

  it("names a 12-lead golden file that the plan does not list", async () => {
    const orphan = "packages/waveforms/src/ecg/golden-12/svt.json";

    const result = await run(["golden-check"], { ...(await currentFiles()), [orphan]: "{}" });

    expect(result.code).toBe(1);
    expect(result.output.at(0)).toBe(`waveform-render: ${orphan}: not in the plan; ${hint}`);
  });

  it("names a figure that the figure table does not plan and a planned figure that is missing", async () => {
    const files = await currentFiles();
    const orphan = "docs/figures/twelve-lead-supraventricular/atrial-fibrillation.png";
    const missing = "docs/figures/twelve-lead-acs/sinus-wellensA.png";
    const withoutMissing = Object.fromEntries(
      Object.entries(files).filter(([path]) => path !== missing),
    );

    const result = await run(["golden-check"], { ...withoutMissing, [orphan]: "" });

    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      `waveform-render: ${orphan}: not in the plan; delete it, or add it to the table of figure-sets.ts and run \`pnpm waveforms:figures\``,
      `waveform-render: ${missing}: missing; run \`pnpm waveforms:figures\``,
      "waveform-render: 2 problem(s)",
    ]);
  });
});

describe("usage", () => {
  it.each([[[]], [["unknown"]], [["render", "extra"]], [["golden", "--x"]]])(
    "exits with 2 and prints the usage for %j",
    async (args) => {
      const result = await run(args);

      expect(result.code).toBe(2);
      expect(result.output).toEqual([USAGE_LINE]);
      expect(result.system.files.size).toBe(0);
    },
  );
});
