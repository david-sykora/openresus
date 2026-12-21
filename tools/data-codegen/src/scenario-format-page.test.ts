import { describe, expect, it } from "vitest";

import { SCENARIO_ISSUE_CODES } from "@openresus/scenario-engine/authoring";

import { runCli } from "./cli.js";
import { fixtureFiles, formatPageFixture, identityFormat } from "./fixtures.test-support.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import {
  BEGIN_MARKER,
  END_MARKER,
  FORMAT_PAGE_PATH,
  listedCodes,
  planFormatPage,
  replaceSection,
} from "./scenario-format-page.js";

import type { MemorySystem } from "./memory-system.test-support.js";
import type { RhythmRow } from "./scenario-format-render.js";

const RHYTHMS: readonly RhythmRow[] = [
  { id: "sinus", name: "Sinus", perfusing: true, defaultRateBpm: 80 },
];

async function plan(
  files: Readonly<Record<string, string>>,
): Promise<Awaited<ReturnType<typeof planFormatPage>>> {
  return planFormatPage(createMemorySystem(files), identityFormat, RHYTHMS);
}

interface CliRun {
  readonly code: number;
  readonly output: readonly string[];
}

function withoutFile(
  files: Readonly<Record<string, string>>,
  path: string,
): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(files).filter(([name]) => name !== path));
}

async function run(command: "gen" | "check", system: MemorySystem): Promise<CliRun> {
  const output: string[] = [];
  const code = await runCli({
    args: [command],
    system,
    format: identityFormat,
    formatMarkdown: identityFormat,
    writeOut: (line) => {
      output.push(line);
    },
  });
  return { code, output };
}

describe("replaceSection", () => {
  it("SI-17 replaces what stands between the markers and keeps the rest of the page", () => {
    const page = `before\n\n${BEGIN_MARKER}\n\nold\n\n${END_MARKER}\n\nafter\n`;

    expect(replaceSection(page, "new\n")).toBe(
      `before\n\n${BEGIN_MARKER}\n\nnew\n\n${END_MARKER}\n\nafter\n`,
    );
  });

  it.each([
    ["no marker", "text only"],
    ["a begin marker without an end", `${BEGIN_MARKER}\n`],
    ["two sections", `${BEGIN_MARKER}\n${END_MARKER}\n${BEGIN_MARKER}\n${END_MARKER}\n`],
    ["the end before the begin", `${END_MARKER}\n${BEGIN_MARKER}\n`],
  ])("SI-17 refuses a page with %s", (_name, page) => {
    expect(replaceSection(page, "x")).toHaveProperty("problem");
  });
});

describe("listedCodes", () => {
  it("SI-19 reads the first cell of every row of the table under the heading and stops at the next heading", () => {
    expect(listedCodes(formatPageFixture(["a", "b"]))).toEqual(["a", "b"]);
  });

  it("SI-19 reads to the end of a page whose table is the last section, and nothing without the heading", () => {
    expect(listedCodes("\n## Validator codes\n\n| `x` | y |\n")).toEqual(["x"]);
    expect(listedCodes("# No codes here\n")).toEqual([]);
  });
});

describe("planFormatPage", () => {
  it("SI-17 writes the section between the markers and leaves the hand-written text", async () => {
    const result = await plan(fixtureFiles());

    expect(result.kind).toBe("ready");
    const source = result.kind === "ready" ? result.file.source : "";
    expect(source).toContain("Hand-written text before the section.");
    expect(source).toContain("## Reference");
    expect(source).toContain("| `sinus` | Sinus | yes | 80 |");
    expect(source).toContain("## Minimal example");
    expect(source).toContain("# full\nschemaVersion: 1");
    expect(source.indexOf("## Reference")).toBeGreaterThan(source.indexOf(BEGIN_MARKER));
    expect(source.indexOf("## Reference")).toBeLessThan(source.indexOf(END_MARKER));
  });

  it("SI-19 names the page when it is missing", async () => {
    const without = withoutFile(fixtureFiles(), FORMAT_PAGE_PATH);

    expect(await plan(without)).toEqual({
      kind: "problems",
      problems: [`${FORMAT_PAGE_PATH}: missing`],
    });
  });

  it("SI-19 names the page when its markers are wrong", async () => {
    const files = { ...fixtureFiles(), [FORMAT_PAGE_PATH]: "# No markers\n" };

    const result = await plan(files);

    expect(result.kind === "problems" && result.problems[0]).toContain(FORMAT_PAGE_PATH);
  });

  it("SI-19 names an example file that is missing", async () => {
    const without = withoutFile(fixtureFiles(), "docs/scenarios/examples/full.yaml");

    expect(await plan(without)).toEqual({
      kind: "problems",
      problems: [
        "docs/scenarios/examples/full.yaml: missing (embedded in docs/scenarios/format.md)",
      ],
    });
  });

  it("SI-19 fails when the table of codes misses a code of the validator", async () => {
    const files = {
      ...fixtureFiles(),
      [FORMAT_PAGE_PATH]: formatPageFixture(SCENARIO_ISSUE_CODES.slice(1)),
    };

    const result = await plan(files);

    expect(result).toEqual({
      kind: "problems",
      problems: [
        `${FORMAT_PAGE_PATH}: the table "Validator codes" misses ${SCENARIO_ISSUE_CODES[0]}`,
      ],
    });
  });

  it("SI-19 fails when the table of codes lists a code the validator does not report", async () => {
    const files = {
      ...fixtureFiles(),
      [FORMAT_PAGE_PATH]: formatPageFixture([...SCENARIO_ISSUE_CODES, "madeUp"]),
    };

    expect(await plan(files)).toEqual({
      kind: "problems",
      problems: [
        `${FORMAT_PAGE_PATH}: the table "Validator codes" lists codes the validator does not report: madeUp`,
      ],
    });
  });
});

describe("the format page in the commands", () => {
  it("SI-19 data:check is clean after data:gen and fails, naming the page, when the section is stale", async () => {
    const system = createMemorySystem(fixtureFiles());
    await run("gen", system);
    expect((await run("check", system)).code).toBe(0);

    const page = system.files.get(FORMAT_PAGE_PATH) ?? "";
    system.writeTextFile(FORMAT_PAGE_PATH, page.replace("| `id` |", "| `renamed` |"));
    const stale = await run("check", system);

    expect(stale.code).toBe(1);
    expect(stale.output).toContain(
      `data-codegen: ${FORMAT_PAGE_PATH}: stale; run \`pnpm data:gen\``,
    );
  });

  it("SI-19 data:check fails, naming the page, when the table of codes differs from the validator", async () => {
    const files = {
      ...fixtureFiles(),
      [FORMAT_PAGE_PATH]: formatPageFixture(SCENARIO_ISSUE_CODES.slice(1)),
    };

    const result = await run("check", createMemorySystem(files));

    expect(result.code).toBe(1);
    expect(result.output.join("\n")).toContain(FORMAT_PAGE_PATH);
  });

  it("SI-19 data:gen writes nothing when the page has a problem", async () => {
    const system = createMemorySystem({ ...fixtureFiles(), [FORMAT_PAGE_PATH]: "# No markers\n" });

    const result = await run("gen", system);

    expect(result.code).toBe(1);
    expect(system.files.get(FORMAT_PAGE_PATH)).toBe("# No markers\n");
  });
});
