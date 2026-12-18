import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS, STEMI_PRESETS } from "@openresus/protocol";
import type { EcgPathologyValue } from "@openresus/protocol";

import { acsPageCases } from "./figure-sets.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { decodePng, imageFingerprint } from "./png-decoder.js";
import { runAll } from "./run-all.js";
import { createSystemAccess } from "./system.js";
import { runTwelveLeadCli } from "./twelve-lead-cli.js";

import type { MemorySystem } from "./memory-system.test-support.js";

interface Run {
  readonly code: number | undefined;
  readonly output: readonly string[];
  readonly system: MemorySystem;
}

const USAGE_LINE =
  "waveform-render: Usage: waveform-render twelve-lead --out <dir> --rhythm <id> [--rhythm <id>]... [--preset <id> [--st <mm>] [--stage <id>]] (a folder inside the repository; `pnpm waveforms:figures` writes the committed sets)";

/** The pages of `twelve-lead-supraventricular`; atrial fibrillation and flutter are in `twelve-lead-continuous` only. */
const SUPRAVENTRICULAR_RHYTHMS: readonly string[] = [
  "sinus",
  "sinus-bradycardia",
  "sinus-tachycardia",
  "svt",
  "junctional",
  "av-block-1",
  "av-block-2-mobitz-1",
  "av-block-2-mobitz-2",
  "pea",
  "bundle-branch-block",
  "right-bundle-branch-block",
];

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

/** Time allowed to draw all pages; drawing takes seconds, more under coverage. */
const SLOW_TEST_MS = 120_000;

function run(args: readonly string[]): Run {
  const output: string[] = [];
  const system = createMemorySystem({});
  const code = runTwelveLeadCli({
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

describe("twelve-lead command", () => {
  it(
    "writes the 11 pages of twelve-lead-supraventricular into their folder with the figures command, each under 120 KB",
    async () => {
      const output: string[] = [];
      const system = createMemorySystem({});

      const code = await runAll({
        args: ["figures", "twelve-lead-supraventricular"],
        system,
        format: (source) => Promise.resolve(source),
        writeOut: (line) => {
          output.push(line);
        },
      });

      expect(code).toBe(0);
      expect([...system.files.keys()]).toEqual(
        SUPRAVENTRICULAR_RHYTHMS.map((id) => `docs/figures/twelve-lead-supraventricular/${id}.png`),
      );
      for (const path of system.files.keys()) {
        const bytes = bytesOf(system, path);
        expect(Array.from(bytes.slice(0, 4)), path).toEqual(PNG_SIGNATURE);
        expect(bytes.length, path).toBeLessThan(120_000);
      }
      expect(output).toHaveLength(11);
      expect(output.at(0)).toMatch(
        /^waveform-render: wrote docs\/figures\/twelve-lead-supraventricular\/sinus\.png \(\d+ bytes\)$/u,
      );
    },
    SLOW_TEST_MS,
  );

  it("draws only the rhythms asked for with --rhythm, repeated, into the folder of --out", () => {
    const result = run([
      "twelve-lead",
      "--out",
      "tmp/pages",
      "--rhythm",
      "pea",
      "--rhythm",
      "sinus",
    ]);

    expect(result.code).toBe(0);
    expect([...result.system.files.keys()]).toEqual(["tmp/pages/pea.png", "tmp/pages/sinus.png"]);
    expect(result.output).toHaveLength(2);
  });

  it.each([
    [["twelve-lead"]],
    [["twelve-lead", "--rhythm", "sinus"]],
    [["twelve-lead", "--out", "tmp/pages"]],
    [["twelve-lead", "--out", "tmp/pages", "--rhythm", "no-such-rhythm"]],
    [["twelve-lead", "--rhythm"]],
    [["twelve-lead", "--out"]],
    [["twelve-lead", "--out", "--rhythm", "sinus"]],
    [["twelve-lead", "--colour", "red"]],
    [["twelve-lead", "sinus"]],
    [["twelve-lead", "--out", "/tmp/pages", "--rhythm", "sinus"]],
    [["twelve-lead", "--out", "../outside", "--rhythm", "sinus"]],
    [["twelve-lead", "--out", "docs/../../outside", "--rhythm", "sinus"]],
    [["twelve-lead", "--out", "", "--rhythm", "sinus"]],
  ])("exits with 2, prints the usage and writes nothing for %j", (args) => {
    const result = run(args);

    expect(result.code).toBe(2);
    expect(result.output).toEqual([USAGE_LINE]);
    expect(result.system.files.size).toBe(0);
  });

  it("leaves every other command to the other runners", () => {
    expect(run(["golden"]).code).toBeUndefined();
    expect(run([]).code).toBeUndefined();
  });

  it("is part of the waveform-render command line", async () => {
    const output: string[] = [];
    const system = createMemorySystem({});

    const code = await runAll({
      args: ["twelve-lead", "--out", "pages", "--rhythm", "asystole"],
      system,
      format: (source) => Promise.resolve(source),
      writeOut: (line) => {
        output.push(line);
      },
    });

    expect(code).toBe(0);
    expect([...system.files.keys()]).toEqual(["pages/asystole.png"]);
  });
});

describe("twelve-lead command with an ECG pathology", () => {
  it("writes a page named after the rhythm, the preset, the ST value and the stage for --preset, --st and --stage", () => {
    const result = run([
      "twelve-lead",
      "--out",
      "tmp/pages",
      "--rhythm",
      "sinus",
      "--preset",
      "stemiProximalLad",
      "--st",
      "4.5",
      "--stage",
      "acute",
    ]);

    expect(result.code).toBe(0);
    expect([...result.system.files.keys()]).toEqual([
      "tmp/pages/sinus-stemiProximalLad-4.5-acute.png",
    ]);
    expect(result.output).toHaveLength(1);
    expect(result.output.at(0)).toMatch(/sinus-stemiProximalLad-4\.5-acute\.png \(\d+ bytes\)$/u);
  });

  it("names pages of one preset at another stage or ST value differently, so they do not overwrite each other", () => {
    const named = (st: string, stage: string): string | undefined =>
      [
        ...run([
          "twelve-lead",
          "--out",
          "tmp",
          "--rhythm",
          "sinus",
          "--preset",
          "stemiProximalLad",
          "--st",
          st,
          "--stage",
          stage,
        ]).system.files.keys(),
      ].at(0);

    expect(named("4.5", "acute")).toBe("tmp/sinus-stemiProximalLad-4.5-acute.png");
    expect(named("4.5", "evolved")).toBe("tmp/sinus-stemiProximalLad-4.5-evolved.png");
    expect(named("6", "acute")).toBe("tmp/sinus-stemiProximalLad-6-acute.png");
  });

  it("takes a preset without an ST value or a stage with --preset alone, and none", () => {
    const fixed = run(["twelve-lead", "--out", "tmp", "--rhythm", "sinus", "--preset", "wellensA"]);
    const none = run(["twelve-lead", "--out", "tmp", "--rhythm", "sinus", "--preset", "none"]);
    const depression = run([
      "twelve-lead",
      "--out",
      "tmp",
      "--rhythm",
      "sinus",
      "--preset",
      "nsteLateral",
      "--st",
      "1.5",
    ]);

    expect(fixed.code).toBe(0);
    expect([...fixed.system.files.keys()]).toEqual(["tmp/sinus-wellensA.png"]);
    expect(none.code).toBe(0);
    expect([...none.system.files.keys()]).toEqual(["tmp/sinus-none.png"]);
    expect(depression.code).toBe(0);
    expect([...depression.system.files.keys()]).toEqual(["tmp/sinus-nsteLateral-1.5.png"]);
  });

  it.each([
    ["an unknown preset", ["--preset", "stemiNowhere"]],
    ["an ST value without a preset", ["--st", "4.5"]],
    ["a stage without a preset", ["--stage", "acute"]],
    ["a STEMI preset without ST value and stage", ["--preset", "stemiProximalLad"]],
    ["a STEMI preset without a stage", ["--preset", "stemiProximalLad", "--st", "4.5"]],
    [
      "an ST value below the range",
      ["--preset", "stemiProximalLad", "--st", "0.4", "--stage", "acute"],
    ],
    [
      "an ST value above the range",
      ["--preset", "stemiProximalLad", "--st", "10.5", "--stage", "acute"],
    ],
    [
      "an ST value off the step grid",
      ["--preset", "stemiProximalLad", "--st", "4.6", "--stage", "acute"],
    ],
    [
      "an ST value that is not a number",
      ["--preset", "stemiProximalLad", "--st", "high", "--stage", "acute"],
    ],
    ["an unknown stage", ["--preset", "stemiProximalLad", "--st", "4.5", "--stage", "subacute"]],
    [
      "a stage for a preset without stages",
      ["--preset", "deWinter", "--st", "2", "--stage", "acute"],
    ],
    ["an ST value for a preset without one", ["--preset", "wellensA", "--st", "2"]],
    ["an ST value for none", ["--preset", "none", "--st", "1"]],
  ])("exits with 2, prints the usage and writes nothing for %s", (_name, options) => {
    const result = run(["twelve-lead", "--out", "tmp", "--rhythm", "sinus", ...options]);

    expect(result.code).toBe(2);
    expect(result.output).toEqual([USAGE_LINE]);
    expect(result.system.files.size).toBe(0);
  });

  it("is part of the waveform-render command line", async () => {
    const output: string[] = [];
    const system = createMemorySystem({});

    const code = await runAll({
      args: ["twelve-lead", "--out", "pages", "--rhythm", "asystole", "--preset", "hyperacuteT"],
      system,
      format: (source) => Promise.resolve(source),
      writeOut: (line) => {
        output.push(line);
      },
    });

    expect(code).toBe(0);
    expect([...system.files.keys()]).toEqual(["pages/asystole-hyperacuteT.png"]);
  });
});

/** The folder of the review pages of the ACS presets and the size each page stays under, in bytes. */
const ACS_DIRECTORY = "docs/figures/twelve-lead-acs";
const ACS_PAGE_LIMIT = 80_000;

/** The command line options of the pathology of a page (every page is pinned to the command). */
function optionsOf(value: EcgPathologyValue): readonly string[] {
  return [
    "--preset",
    value.preset,
    ...(value.stMm === null ? [] : ["--st", String(value.stMm)]),
    ...(value.stage === null ? [] : ["--stage", value.stage]),
  ];
}

/** The name of a case in the test title: the preset and, for a STEMI preset, the stage. */
function caseName(value: EcgPathologyValue): string {
  return [value.preset, ...(value.stage === null ? [] : [value.stage])].join(" ");
}

describe("review pages of the presets and stages", () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url));
  const system = createSystemAccess(root);
  const committed = (path: string): Uint8Array => new Uint8Array(readFileSync(join(root, path)));

  it("has the 47 pages of the seven presets without stages and the 40 stages of the STEMI presets, named as the command writes them", () => {
    const cases = acsPageCases();
    const defaultSt = new Map<string, number | null>(
      Object.entries(ECG_PATHOLOGY_PRESETS).map(([id, info]) => [
        id,
        info.st === null ? null : info.st.defaultMm,
      ]),
    );
    const expected = cases.map((value) =>
      [
        "sinus",
        value.preset,
        ...(value.stMm === null ? [] : [String(value.stMm)]),
        ...(value.stage === null ? [] : [value.stage]),
      ].join("-"),
    );

    expect(cases).toHaveLength(47);
    expect(new Set(cases.map((value) => value.preset)).size).toBe(15);
    expect(cases.filter((value) => value.stage !== null)).toHaveLength(STEMI_PRESETS.length * 5);
    for (const value of cases) {
      expect(value.stMm, caseName(value)).toBe(defaultSt.get(value.preset));
    }
    expect([...system.listFiles(ACS_DIRECTORY)].sort()).toEqual(
      expected.map((name) => `${name}.png`).sort(),
    );
  });

  it("keeps every page under 80 KB", () => {
    for (const name of system.listFiles(ACS_DIRECTORY)) {
      const size = committed(`${ACS_DIRECTORY}/${name}`).length;

      expect(size, name).toBeGreaterThan(5000);
      expect(size, name).toBeLessThan(ACS_PAGE_LIMIT);
    }
  });

  // The pages are compared by their decoded pixels, not by their bytes: the compressed bytes
  // depend on the zlib build of the machine that wrote them.
  it.each(acsPageCases().map((value) => [caseName(value), value] as const))(
    "has the page of %s as the command draws it now",
    (_name, value) => {
      const result = run([
        "twelve-lead",
        "--out",
        ACS_DIRECTORY,
        "--rhythm",
        "sinus",
        ...optionsOf(value),
      ]);

      const [path] = [...result.system.files.keys()];
      expect(result.code).toBe(0);
      expect(path).toBeDefined();
      expect(imageFingerprint(decodePng(committed(path ?? "")))).toBe(
        imageFingerprint(decodePng(bytesOf(result.system, path ?? ""))),
      );
    },
    SLOW_TEST_MS,
  );
});
