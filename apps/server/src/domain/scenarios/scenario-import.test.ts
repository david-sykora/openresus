import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";

import { createPatientCatalogue } from "@openresus/physiology";
import {
  MAX_IMPORT_ISSUE_TEXT_LENGTH,
  MAX_SCENARIO_IMPORT_BYTES,
  STORED_IMPORT_FILE_NAME_LENGTH,
} from "@openresus/protocol";

import {
  importScenarioFile,
  importedPayloadOf,
  storedFileName,
  toImportIssue,
} from "./scenario-import.js";
import { scenarioReferencesOf } from "./scenario-references.js";

const REFERENCES = scenarioReferencesOf(createPatientCatalogue());

const VALID = `
schemaVersion: 1
id: whatever
version: 2
title: { cs: "Titul" }
summary: { cs: "Souhrn" }
briefing: { cs: "Zadání" }
category: rhythm
patientGroup: adult
patient: { sex: male, ageYears: 40, weightKg: 70 }
clock: { cs: "od příjezdu" }
estimatedMinutes: 5
keyTasks: []
phases:
  - id: only
    title: { cs: "Fáze" }
    description: { cs: "Popis" }
    patient:
      rhythmId: sinus
      vitals: { spo2: 97, systolic: 120, diastolic: 80, rr: 14, etco2: 38 }
    tasks: []
    transitions: []
extraTasks: []
`;

/** The largest story an author could write: full lists of phases, tasks and transitions, all texts in three languages. */
function fullScenario(): string {
  const text = (value: string): object => ({ en: value, cs: value, uk: value });
  const phaseIndexes = Array.from({ length: 20 }, (_value, index) => index);
  return stringify({
    ...parse(VALID),
    title: text("Title"),
    summary: text("Summary"),
    briefing: text("Briefing"),
    clock: text("Clock"),
    phases: phaseIndexes.map((phase) => ({
      id: `phase-${String(phase)}`,
      title: text("Phase"),
      description: text("Description"),
      patient: { rhythmId: "sinus", rateBpm: 80, vitals: { spo2: 90, systolic: 100 } },
      tasks: Array.from({ length: 8 }, (_value, task) => ({
        id: `task-${String(phase)}-${String(task)}`,
        label: text("Task"),
        auto: { type: "defibrillate", minEnergyJ: 100 },
        note: text("Note"),
        deadlineMs: 5_000,
      })),
      transitions: Array.from({ length: phase === 19 ? 0 : 6 }, () => ({
        source: "patient",
        to: `phase-${String(phase + 1)}`,
        label: text("Transition"),
        condition: { vital: "spo2", below: 90, forMs: 1_000 },
      })),
    })),
  });
}

describe("scenarioReferencesOf", () => {
  it("SI-04 gives the rhythm ids of the catalogue and the numeric vital names of the patient", () => {
    expect(REFERENCES.rhythmIds).toContain("sinus");
    expect(REFERENCES.rhythmIds).toContain("vf-coarse");
    expect(REFERENCES.vitalNames).toEqual(expect.arrayContaining(["hr", "spo2", "systolic"]));
  });
});

describe("importScenarioFile", () => {
  it("SI-06 a valid file is ready: the id is import- and 8 hex digits of the sha256 that is returned", () => {
    const result = importScenarioFile(VALID, REFERENCES);

    expect(result.kind).toBe("ready");
    if (result.kind !== "ready") {
      return;
    }
    expect(result.definition.id).toBe(`import-${result.sha256.slice(0, 8)}`);
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/u);
    expect(result.languages).toEqual(["cs"]);
    expect(result.definition.title.en).toBe("Titul");
    expect(Object.isFrozen(result.definition)).toBe(true);
  });

  it("SI-06 the same story has the same id however the keys are ordered and whatever the file's id is", () => {
    const reordered = VALID.replace("id: whatever\nversion: 2\n", "version: 2\nid: another\n");

    const first = importScenarioFile(VALID, REFERENCES);
    const second = importScenarioFile(reordered, REFERENCES);

    expect(reordered).not.toBe(VALID);
    expect(second).toMatchObject({
      kind: "ready",
      sha256: first.kind === "ready" ? first.sha256 : "",
    });
  });

  it("SI-05 the warning deteriorationWithoutRecovery is not passed on, the other warnings are", () => {
    const withWarnings = VALID.replace(
      "    transitions: []\nextraTasks: []",
      `    deterioration: true
    transitions:
      - { source: instructor, to: bad, label: { cs: "x" } }
  - id: bad
    title: { cs: "Zlá" }
    description: { cs: "Popis" }
    patient: { rhythmId: sinus }
    deterioration: true
    tasks: []
    transitions: []
  - id: lost
    title: { cs: "Ztracená" }
    description: { cs: "Popis" }
    patient: { rhythmId: sinus }
    tasks: []
    transitions: []
extraTasks: []`,
    );

    const result = importScenarioFile(withWarnings, REFERENCES);

    expect(result.kind).toBe("ready");
    if (result.kind === "ready") {
      expect(result.warnings.map((warning) => warning.code)).toEqual([
        "unreachablePhase",
        "perfusingPhaseWithoutVitals",
        "perfusingPhaseWithoutVitals",
      ]);
    }
  });

  it("SI-02 a YAML problem is the only problem", () => {
    expect(importScenarioFile("a: [", REFERENCES)).toMatchObject({
      kind: "problems",
      more: 0,
      problems: [{ code: "yaml" }],
    });
  });

  it("SI-04 a validator error gives problems, never a definition", () => {
    const result = importScenarioFile(
      VALID.replace("rhythmId: sinus", "rhythmId: nope"),
      REFERENCES,
    );

    expect(result).toMatchObject({ kind: "problems", problems: [{ code: "unknownRhythm" }] });
  });
});

describe("SI-14 the files of the repository", () => {
  const scenarios = new URL("../../../../../scenarios/", import.meta.url);
  const examples = new URL("../../../../../docs/scenarios/examples/", import.meta.url);
  const files = [scenarios, examples].flatMap((folder) =>
    readdirSync(folder)
      .filter((name) => name.endsWith(".yaml"))
      .map((name): readonly [string, URL] => [name, new URL(name, folder)]),
  );

  it("SI-14 there are files to import", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(files)("SI-14 %s can be imported", (_name, url) => {
    expect(importScenarioFile(readFileSync(url, "utf8"), REFERENCES).kind).toBe("ready");
  });

  it("SI-21 the minimal and the full example import with no warning, and the full one has every kind of transition", () => {
    for (const name of ["import-minimal.yaml", "full.yaml"]) {
      const result = importScenarioFile(readFileSync(new URL(name, examples), "utf8"), REFERENCES);

      expect(result).toMatchObject({ kind: "ready", warnings: [] });
    }
    const full = readFileSync(new URL("full.yaml", examples), "utf8");
    for (const source of ["monitor", "task", "patient", "time", "instructor"]) {
      expect(full).toContain(`source: ${source}`);
    }
  });

  it("SI-02 a scenario with 20 phases, 160 tasks, 114 transitions and every text in three languages can be imported", () => {
    expect(importScenarioFile(fullScenario(), REFERENCES).kind).toBe("ready");
  });
});

/**
 * Texts that once kept the server busy for seconds or ran it out of memory. The time limit is many
 * times what they need now (below 0.1 s) and far below what they took (3 to 45 s, or a crash), so
 * the speed of the machine does not decide; Vitest also fails a synchronous test that is too long.
 */
const HOSTILE_TIME_LIMIT_MS = 2_500;

/** A text of the largest size the route accepts, filled with one piece. */
function filled(start: string, piece: (index: number) => string, end = ""): string {
  const pieces: string[] = [];
  let left = MAX_SCENARIO_IMPORT_BYTES - start.length - end.length;
  for (let index = 0; ; index += 1) {
    const next = piece(index);
    left -= next.length;
    if (left < 0) {
      return `${start}${pieces.join("")}${end}`;
    }
    pieces.push(next);
  }
}

describe("SI-02 a hostile file is refused quickly and with one problem", () => {
  const number = (index: number): string => index.toString(36);
  const emptyMaps = (count: number): string => Array.from({ length: count }, () => "{}").join(",");
  const aliases = (count: number): string =>
    Array.from({ length: count }, () => "{ tasks: *a }").join(",");

  it.each([
    ["unique keys", filled("", (index) => `k${number(index)}: 1\n`)],
    ["unique keys in a flow map", filled("a: {", (index) => `${number(index)},`, "}")],
    ["unknown keys of a phase", filled("phases: [{", (index) => `${number(index)},`, "}]")],
    ["empty phases", filled("phases: [", () => "{},", "]")],
    ["empty tasks", filled("phases: [{ tasks: [", () => "{},", "]}]")],
    ["documents", filled("", () => "---\n")],
    ["unknown tags", filled("a: [", () => "!a x,", "]")],
    ["bad values", filled("a: [", () => "@,", "]")],
    ["closing brackets", filled("", () => "]")],
    ["opening brackets", filled("", () => "[")],
    ["bad escapes in one text", filled('a: "', () => "\\}", '"')],
    ["an ordered map", filled("a: !!omap [", (index) => `${number(index)}: 1,`, "]")],
    ["45 aliases of 20 000 empty maps", `a: &a [${emptyMaps(20_000)}]\nphases: [${aliases(45)}]\n`],
    ["45 aliases of 2 000 empty maps", `a: &a [${emptyMaps(2_000)}]\nphases: [${aliases(45)}]\n`],
    ["300 aliases of a short list", `a: &a [${emptyMaps(40)}]\nphases: [${aliases(300)}]\n`],
    ["an alias of the map around it", "phases: &a\n  - tasks: *a\n"],
  ])(
    "SI-02 %s",
    (_name, source) => {
      const result = importScenarioFile(source, REFERENCES);

      expect(result).toMatchObject({ kind: "problems", more: 0 });
      expect(result.kind === "problems" && result.problems).toHaveLength(1);
    },
    HOSTILE_TIME_LIMIT_MS,
  );

  it("SI-04 a list of 51 items is one problem at the list, a list of 21 phases goes to the validator", () => {
    const phases = (count: number): string => `phases: [${emptyMaps(count)}]\n`;

    expect(importScenarioFile(phases(51), REFERENCES)).toEqual({
      kind: "problems",
      problems: [{ code: "schema", path: "phases", params: { zodCode: "too_big" } }],
      more: 0,
    });

    const short = importScenarioFile(phases(21), REFERENCES);
    const paths = short.kind === "problems" ? short.problems.map((problem) => problem.path) : [];
    expect(paths).toContain("schemaVersion");
  });
});

describe("toImportIssue", () => {
  it("SI-04 cuts a path and the values of the parameters to the length the answer allows", () => {
    const long = "x".repeat(MAX_IMPORT_ISSUE_TEXT_LENGTH + 50);

    const issue = toImportIssue({
      code: "unknownTask",
      path: long,
      params: { [long]: long, count: 3, flag: true },
    });

    expect(issue.path).toHaveLength(MAX_IMPORT_ISSUE_TEXT_LENGTH);
    expect(Object.keys(issue.params)).toEqual([
      "x".repeat(MAX_IMPORT_ISSUE_TEXT_LENGTH),
      "count",
      "flag",
    ]);
    expect(issue.params["count"]).toBe(3);
    expect(issue.params["x".repeat(MAX_IMPORT_ISSUE_TEXT_LENGTH)]).toHaveLength(
      MAX_IMPORT_ISSUE_TEXT_LENGTH,
    );
  });
});

describe("storedFileName", () => {
  it.each([
    ["moje.yaml", "moje.yaml"],
    ["C:\\Users\\me\\moje.yaml", "moje.yaml"],
    ["/home/me/moje.yaml", "moje.yaml"],
    ["slozka/podslozka/", "podslozka"],
    ["///", "///"],
    ["bez-pripony", "bez-pripony"],
  ])("%s is stored as %s", (given, stored) => {
    expect(storedFileName(given)).toBe(stored);
  });

  it("is cut to 120 characters and a name of exactly 120 stays", () => {
    expect(storedFileName("n".repeat(STORED_IMPORT_FILE_NAME_LENGTH))).toHaveLength(120);
    expect(storedFileName("n".repeat(STORED_IMPORT_FILE_NAME_LENGTH + 1))).toHaveLength(120);
  });
});

describe("importedPayloadOf", () => {
  it("SI-08 is the payload of the entry: the definition as JSON, the stored name and the hash", () => {
    const result = importScenarioFile(VALID, REFERENCES);
    if (result.kind !== "ready") {
      throw new Error("the test file is not valid");
    }

    const payload = importedPayloadOf(result, "dir/moje.yaml");

    expect(payload).toMatchObject({
      scenarioId: result.definition.id,
      fileName: "moje.yaml",
      sha256: result.sha256,
      languages: ["cs"],
      warnings: [],
    });
    expect(payload.definition).toEqual(JSON.parse(JSON.stringify(result.definition)));
    expect(Object.isFrozen(payload.definition)).toBe(false);
  });
});
