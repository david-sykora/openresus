import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createPatientCatalogue } from "@openresus/physiology";
import type { TextLocale } from "@openresus/protocol";

import { importScenarioFile } from "./scenario-import.js";
import {
  PROMPT_BEGIN,
  PROMPT_CHANGED_MESSAGE,
  PROMPT_END,
  RecordingSchema,
  promptDrift,
  promptHashOf,
  promptTextOf,
} from "./scenario-prompt.test-support.js";
import { scenarioReferencesOf } from "./scenario-references.js";

import type { ImportReady } from "./scenario-import.js";
import type { Recording } from "./scenario-prompt.test-support.js";

const REFERENCES = scenarioReferencesOf(createPatientCatalogue());
const PAGE = new URL("../../../../../docs/scenarios/format.md", import.meta.url);
const OUTPUTS = new URL("../../../../../docs/scenarios/examples/prompt/", import.meta.url);

const page = readFileSync(PAGE, "utf8");
const recording: Recording = RecordingSchema.parse(
  JSON.parse(readFileSync(new URL("recording.json", OUTPUTS), "utf8")),
);

/** What a recorded answer must show, from the request it answers. */
interface Expectation {
  readonly file: string;
  readonly languages: readonly TextLocale[];
  readonly matcher: (ready: ImportReady) => boolean;
}

/** The types of every matcher a scenario uses: a task `auto` or a `monitor` transition condition. */
function matcherTypes(ready: ImportReady): readonly string[] {
  return ready.definition.phases.flatMap((phase) => [
    ...phase.tasks.flatMap((task) => (task.auto === undefined ? [] : [task.auto.type])),
    ...phase.transitions.flatMap((transition) =>
      transition.source === "monitor" ? [transition.condition.type] : [],
    ),
  ]);
}

/** Whether a matcher of the scenario asks for an energy per kilogram. */
function usesEnergyPerKg(ready: ImportReady): boolean {
  const text = JSON.stringify(ready.definition);
  return text.includes('"minEnergyJPerKg"');
}

const EXPECTATIONS: readonly Expectation[] = [
  {
    file: "adult-vf-arrest.yaml",
    languages: ["en"],
    matcher: (ready) => matcherTypes(ready).includes("defibrillate"),
  },
  {
    file: "child-trauma.yaml",
    languages: ["cs"],
    matcher: (ready) => matcherTypes(ready).includes("defibrillate") && usesEnergyPerKg(ready),
  },
  {
    file: "bradycardia-pacing.yaml",
    languages: ["en", "cs", "uk"],
    matcher: (ready) =>
      matcherTypes(ready).includes("pacingCaptured") &&
      ready.definition.phases.some((phase) => phase.patient.pacedVitals !== undefined),
  },
];

describe("the recorded answers to the prompt", () => {
  it("SI-27 recording.json lists the three answers, each with the request that replaced the placeholder", () => {
    expect(recording.outputs.map((output) => output.file)).toEqual(
      EXPECTATIONS.map((expectation) => expectation.file),
    );
    for (const output of recording.outputs) {
      expect(output.request.length).toBeGreaterThan(40);
    }
  });

  it("SI-27 recording.json holds nothing but the hash and the requests", () => {
    const raw = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(readFileSync(new URL("recording.json", OUTPUTS), "utf8")));

    expect(Object.keys(raw).sort()).toEqual(["outputs", "promptSha256"]);
  });

  it.each(EXPECTATIONS)(
    "SI-28 $file is imported as it was given, with the languages and the matchers of its request",
    ({ file, languages, matcher }) => {
      const text = readFileSync(new URL(file, OUTPUTS), "utf8");

      const result = importScenarioFile(text, REFERENCES);

      expect(result.kind).toBe("ready");
      if (result.kind === "ready") {
        expect(result.languages).toEqual(languages);
        expect(matcher(result)).toBe(true);
      }
      expect(text).not.toContain("```");
    },
  );
});

describe("the prompt on the format page", () => {
  const prompt = promptTextOf(page) ?? "";

  it("SI-26 stands once between its markers, in one fenced text block", () => {
    expect(page.split(PROMPT_BEGIN)).toHaveLength(2);
    expect(page.split(PROMPT_END)).toHaveLength(2);
    expect(prompt.length).toBeGreaterThan(500);
  });

  it("SI-26 links the page by its absolute address and asks for the text of the page when it cannot be opened", () => {
    expect(prompt).toContain(
      "https://github.com/david-sykora/openresus/blob/main/docs/scenarios/format.md",
    );
    expect(prompt).toContain("ask me to paste the text of the page");
  });

  it("SI-26 asks for exactly one YAML document, with no code fence, anchors, aliases or tags", () => {
    expect(prompt).toContain("exactly one YAML document");
    expect(prompt).toContain("no Markdown code fence");
    expect(prompt).toContain("no anchors, no aliases and no tags");
  });

  it("SI-26 states schemaVersion 1, the rhythm ids of the page, the text length, the limits and the order of phases", () => {
    expect(prompt).toContain("`schemaVersion: 1`");
    expect(prompt).toContain('only from the section "Rhythm ids"');
    expect(prompt).toContain("at most 200 characters");
    expect(prompt).toContain("at most 20 phases");
    expect(prompt).toContain("only to a phase that comes later in the file");
    expect(prompt).toContain("language or languages named in the description");
  });

  it("SI-26 ends with the placeholder for the description", () => {
    expect(
      prompt.endsWith("<describe the scenario: patient, story, phases, what the team should do>"),
    ).toBe(true);
  });

  it("SI-26 the page explains the use: paste, check, review the content", () => {
    expect(page).toContain('Check the file as described in "Check a file"');
    expect(page).toContain("you are responsible for it");
  });

  it("SI-29 the hash of the prompt is the one the answers were recorded with", () => {
    expect(promptHashOf(prompt), PROMPT_CHANGED_MESSAGE).toBe(recording.promptSha256);
    expect(promptDrift(page, recording)).toBeUndefined();
  });

  it("SI-29 a prompt that differs by one character fails with the message to record the answers again", () => {
    const changed = page.replace("Answer with exactly one", "Answer with exactly One");

    expect(promptDrift(changed, recording)).toBe("the prompt changed: record the outputs again");
  });

  it("SI-29 the hash ignores line-end style and white space after the block, and nothing else", () => {
    const crlf = prompt.replace(/\n/gu, "\r\n");

    expect(promptHashOf(`${crlf}\r\n\r\n`)).toBe(promptHashOf(prompt));
    expect(promptHashOf(` ${prompt}`)).not.toBe(promptHashOf(prompt));
  });

  it("SI-29 the page without markers has no prompt to compare", () => {
    expect(promptDrift("no markers", recording)).toBe("the page has no prompt between its markers");
    expect(promptTextOf(`${PROMPT_BEGIN}\nno block\n${PROMPT_END}`)).toBeUndefined();
  });

  it("SI-30 the page says that the answers were made with this prompt and that every answer must be checked", () => {
    expect(page).toContain("written with the prompt exactly as it stands here");
    expect(page).toContain("check every answer");
  });
});
