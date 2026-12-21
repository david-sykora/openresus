import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { z } from "zod";

import { createPatientCatalogue } from "@openresus/physiology";
import { MAX_SCENARIO_IMPORT_BYTES } from "@openresus/protocol";

import { scenarioReferencesOf } from "../../domain/scenarios/scenario-references.js";
import { openScenarioFile } from "./read-file.js";
import { EXIT_INVALID, EXIT_USAGE, EXIT_VALID, runScenarioCheck } from "./scenario-check.js";

import type { ScenarioCheckInput } from "./scenario-check.js";

const REFERENCES = scenarioReferencesOf(createPatientCatalogue());
const EXAMPLES = new URL("../../../../../docs/scenarios/examples/", import.meta.url);

/** The parts of a phase of the minimal example that the tests change; every other key stays as it is. */
const MinimalPhaseSchema = z.looseObject({
  patient: z.record(z.string(), z.unknown()),
  tasks: z.array(z.unknown()),
});

/** The minimal example: a list of phases and whatever else the file holds. */
const MinimalSchema = z.looseObject({ phases: z.array(MinimalPhaseSchema).min(1) });

type MinimalFile = z.output<typeof MinimalSchema>;
type MinimalPhase = z.output<typeof MinimalPhaseSchema>;

/** The minimal example of the repository, checked against the shape the tests rely on, as a value to change. */
function minimal(): MinimalFile {
  const url = new URL("import-minimal.yaml", EXAMPLES);
  return MinimalSchema.parse(parse(readFileSync(url, "utf8")));
}

/** The first phase of the minimal example. */
function firstPhase(file: MinimalFile): MinimalPhase {
  const phase = file.phases[0];
  if (phase === undefined) {
    throw new Error("The minimal example has no phase");
  }
  return phase;
}

/** The text of a file; a value that occurs twice is written twice, as the import allows no alias. */
function toYaml(file: unknown): string {
  return stringify(file, { aliasDuplicateObjects: false });
}

interface Run {
  readonly code: number;
  readonly out: readonly string[];
  readonly err: readonly string[];
}

/** Runs the command on files that exist only in memory. */
async function run(
  files: Readonly<Record<string, string | Uint8Array<ArrayBuffer>>>,
  names?: readonly string[],
): Promise<Run> {
  const out: string[] = [];
  const err: string[] = [];
  const input: ScenarioCheckInput = {
    files: names ?? Object.keys(files),
    references: REFERENCES,
    openFile: (file) => {
      const content = Object.entries(files).find(([name]) => name === file)?.[1];
      if (content === undefined) {
        return Promise.reject(new Error(`ENOENT: no such file or directory, open '${file}'`));
      }
      return Promise.resolve(new Blob([content]));
    },
    writeOut: (line) => {
      out.push(line);
    },
    writeError: (line) => {
      err.push(line);
    },
  };
  return { code: await runScenarioCheck(input), out, err };
}

describe("scenario:check of a valid file", () => {
  it("SI-22 prints `valid` for the minimal example and exits 0", async () => {
    const result = await run({ "a.yaml": toYaml(minimal()) });

    expect(result).toEqual({ code: EXIT_VALID, out: ["a.yaml: valid"], err: [] });
  });

  it("SI-22 reads a file with a byte order mark as the upload does", async () => {
    const bytes = new TextEncoder().encode(`\uFEFF${toYaml(minimal())}`);

    expect((await run({ "bom.yaml": bytes })).out).toEqual(["bom.yaml: valid"]);
  });

  it("SI-22 prints a warning marked as a warning and exits 0", async () => {
    const file = minimal();
    file.phases.push({ ...firstPhase(file), id: "never-reached", tasks: [] });

    const result = await run({ "w.yaml": toYaml(file) });

    expect(result.code).toBe(EXIT_VALID);
    expect(result.out).toEqual([
      "w.yaml: warning: unreachablePhase at phases.1 (id=never-reached)",
      "w.yaml: valid with 1 warning",
    ]);
  });

  it("SI-22 counts several warnings in the verdict", async () => {
    const file = minimal();
    file.phases.push(
      { ...firstPhase(file), id: "one", tasks: [] },
      { ...firstPhase(file), id: "two", tasks: [] },
    );

    expect((await run({ "w.yaml": toYaml(file) })).out.at(-1)).toBe(
      "w.yaml: valid with 2 warnings",
    );
  });
});

describe("scenario:check of a file with problems", () => {
  it("SI-22 prints the code, the path and the parameters of a problem of the validator and exits 1", async () => {
    const file = minimal();
    file.phases[0] = { ...firstPhase(file), tasks: [], patient: { rhythmId: "no-such-rhythm" } };

    const result = await run({ "b.yaml": toYaml(file) });

    expect(result.code).toBe(EXIT_INVALID);
    expect(result.out).toEqual([
      "b.yaml: unknownRhythm at phases.0.patient.rhythmId (rhythmId=no-such-rhythm)",
      "b.yaml: invalid",
    ]);
  });

  it("SI-22 gives the line and the column of a YAML error", async () => {
    const result = await run({ "c.yaml": "title: [unclosed\nnext: 1\n" });

    expect(result.code).toBe(EXIT_INVALID);
    expect(result.out[0]).toMatch(/^c\.yaml:\d+:\d+: yaml /u);
    expect(result.out.at(-1)).toBe("c.yaml: invalid");
  });

  it("SI-22 refuses an alias, as the import does", async () => {
    const result = await run({ "d.yaml": "a: &x 1\nb: *x\n" });

    expect(result.code).toBe(EXIT_INVALID);
    expect(result.out[0]).toMatch(/^d\.yaml:2:4: yaml /u);
    expect(result.out[0]).toContain("ALIAS_NOT_ALLOWED");
  });

  it("SI-22 lists at most 20 problems and counts the rest", async () => {
    const file = minimal();
    const phase = firstPhase(file);
    file["keyTasks"] = Array.from({ length: 4 }, (_unused, index) => `missing-${String(index)}`);
    file.phases = Array.from({ length: 12 }, (_unused, index) => ({
      ...phase,
      id: `p${String(index)}`,
      patient: { rhythmId: "no-such-rhythm" },
      transitions: [
        { source: "time", to: "nowhere", label: { en: "x" }, condition: { afterMs: 1000 } },
      ],
    }));

    const result = await run({ "e.yaml": toYaml(file) });

    expect(result.code).toBe(EXIT_INVALID);
    expect(result.out.filter((line) => /: [a-zA-Z]+( at |$)/u.test(line)).length).toBeGreaterThan(
      20,
    );
    expect(result.out.at(-2)).toMatch(
      /^e\.yaml: and \d+ more problems \(the first 20 are listed\)$/u,
    );
    expect(result.out).toHaveLength(22);
  });

  it("SI-22 checks every file and exits 1 when one is invalid and the others are valid", async () => {
    const result = await run({ "ok.yaml": toYaml(minimal()), "bad.yaml": "[" });

    expect(result.code).toBe(EXIT_INVALID);
    expect(result.out[0]).toBe("ok.yaml: valid");
    expect(result.out.at(-1)).toBe("bad.yaml: invalid");
  });
});

describe("scenario:check usage errors", () => {
  it("SI-23 exits 2 with the usage line when no file is named", async () => {
    expect(await run({}, [])).toEqual({
      code: EXIT_USAGE,
      out: [],
      err: ["usage: pnpm scenario:check <file.yaml>..."],
    });
  });

  it("SI-23 exits 2 and says why when a file is missing", async () => {
    const result = await run({}, ["gone.yaml"]);

    expect(result.code).toBe(EXIT_USAGE);
    expect(result.err).toEqual([
      "gone.yaml: cannot read the file: ENOENT: no such file or directory, open 'gone.yaml'",
    ]);
  });

  it("SI-23 exits 2 and gives the size when a file is over 256 KiB", async () => {
    const big = new Uint8Array(MAX_SCENARIO_IMPORT_BYTES + 1);

    const result = await run({ "big.yaml": big });

    expect(result.code).toBe(EXIT_USAGE);
    expect(result.out).toEqual([]);
    expect(result.err).toEqual([
      "big.yaml: the file has 262145 bytes; the import accepts at most 262144 bytes (256 KiB)",
    ]);
  });

  it("SI-23 does not read the bytes of a file over 256 KiB", async () => {
    let read = false;
    const err: string[] = [];

    const code = await runScenarioCheck({
      files: ["huge.yaml"],
      references: REFERENCES,
      openFile: () =>
        Promise.resolve({
          size: MAX_SCENARIO_IMPORT_BYTES + 1,
          arrayBuffer: () => {
            read = true;
            return Promise.resolve(new ArrayBuffer(0));
          },
        }),
      writeOut: () => undefined,
      writeError: (line) => err.push(line),
    });

    expect([code, read, err.length]).toEqual([EXIT_USAGE, false, 1]);
  });

  it("SI-23 accepts a file of exactly 256 KiB to the size check", async () => {
    const text = `# ${"x".repeat(MAX_SCENARIO_IMPORT_BYTES - 3)}\n`;
    const bytes = new TextEncoder().encode(text.slice(0, MAX_SCENARIO_IMPORT_BYTES));

    const result = await run({ "edge.yaml": bytes });

    expect(result.err).toEqual([]);
    expect(result.code).toBe(EXIT_INVALID);
  });

  it("SI-23 goes on with the other files after one that cannot be read, and exits 2", async () => {
    const result = await run({ "ok.yaml": toYaml(minimal()), "bad.yaml": "[" }, [
      "gone.yaml",
      "bad.yaml",
      "ok.yaml",
    ]);

    expect(result.code).toBe(EXIT_USAGE);
    expect(result.out).toContain("ok.yaml: valid");
    expect(result.out).toContain("bad.yaml: invalid");
    expect(result.err).toHaveLength(1);
  });

  it("SI-23 gives the reason in the message of the error, also when it is empty", async () => {
    const err: string[] = [];

    const code = await runScenarioCheck({
      files: ["x.yaml"],
      references: REFERENCES,
      openFile: () => Promise.reject(new Error("")),
      writeOut: () => undefined,
      writeError: (line) => {
        err.push(line);
      },
    });

    expect(code).toBe(EXIT_USAGE);
    expect(err).toEqual(["x.yaml: cannot read the file: "]);
  });
});

describe("scenario:check on the disk", () => {
  it("SI-22 reads the files of the repository's examples and writes nothing", async () => {
    const folder = mkdtempSync(join(tmpdir(), "scenario-check-"));
    try {
      const file = join(folder, "one.yaml");
      writeFileSync(file, toYaml(minimal()));
      const before = readdirSync(folder);
      const out: string[] = [];

      const code = await runScenarioCheck({
        files: [file, join(folder, "missing.yaml")],
        references: REFERENCES,
        openFile: openScenarioFile,
        writeOut: (line) => out.push(line),
        writeError: () => undefined,
      });

      expect(code).toBe(EXIT_USAGE);
      expect(out).toEqual([`${file}: valid`]);
      expect(readdirSync(folder)).toEqual(before);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("SI-23 exits 2 for a folder given as a file", async () => {
    const folder = mkdtempSync(join(tmpdir(), "scenario-check-"));
    try {
      mkdirSync(join(folder, "sub"));
      const err: string[] = [];

      const code = await runScenarioCheck({
        files: [join(folder, "sub")],
        references: REFERENCES,
        openFile: openScenarioFile,
        writeOut: () => undefined,
        writeError: (line) => err.push(line),
      });

      expect(code).toBe(EXIT_USAGE);
      expect(err[0]).toContain("cannot read the file");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("SI-22 checks both examples of the format page as they are", async () => {
    for (const name of ["import-minimal.yaml", "full.yaml"]) {
      const file = fileURLToPath(new URL(name, EXAMPLES));
      const out: string[] = [];

      const code = await runScenarioCheck({
        files: [file],
        references: REFERENCES,
        openFile: openScenarioFile,
        writeOut: (line) => out.push(line),
        writeError: () => undefined,
      });

      expect([code, out]).toEqual([EXIT_VALID, [`${file}: valid`]]);
    }
  });
});
