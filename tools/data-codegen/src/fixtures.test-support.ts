import { SCENARIO_ISSUE_CODES } from "@openresus/scenario-engine/authoring";

import { BEGIN_MARKER, END_MARKER, FORMAT_PAGE_PATH } from "./scenario-format-page.js";

/** Test data: a small, valid catalogue as YAML and message catalogues, as files of a repository. */

/** One valid rhythm entry as YAML list text; `id` and `labelKey` can be changed. */
export function rhythmYaml(id = "sinus", labelKey = "physiology.rhythm.sinus"): string {
  return `- id: ${id}
  labelKey: ${labelKey}
  category: perfusing
  defaultRateBpm: 80
  rateRange: { minBpm: 60, maxBpm: 100 }
  defaultAmplitudeMv: 1
  generator:
    id: sinus
    params: { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: normal }
  shockAdvisory: { peakToPeakMv: 1, rateBpm: 80, qrsMs: 90, pulseless: false }
  defaultVitals: { spo2: 98 }
  selectable: true
`;
}

/** One valid preset entry as YAML list text; `rhythmId` and `labelKey` can be changed. */
export function presetYaml(
  id = "normal",
  rhythmId = "sinus",
  labelKey = "physiology.preset.normal",
): string {
  return `- id: ${id}
  labelKey: ${labelKey}
  rhythmId: ${rhythmId}
  vitals: { hr: 80 }
`;
}

/** The `physiology` message catalogue of a locale with the fixture keys. */
export function physiologyJson(extra: Readonly<Record<string, string>> = {}): string {
  return JSON.stringify({
    rhythm: { sinus: "Sinus", asystole: "Asystole", ...extra },
    preset: { normal: "Normal" },
  });
}

/**
 * One valid scenario file as YAML text: two phases, a task and a transition by time. The id, the
 * rhythm and a line that replaces the transition can be changed.
 */
export function scenarioYaml(
  id = "test-scenario",
  rhythmId = "sinus",
  transition = "      - source: time\n        to: second\n        label: { en: Next }\n        condition: { afterMs: 60000 }\n",
): string {
  return `schemaVersion: 1
id: ${id}
version: 1
title: { en: Test scenario }
summary: { en: A story for the tests. }
briefing: { en: For the team. }
category: arrest
patientGroup: adult
patient: { sex: male, ageYears: 60, weightKg: 80 }
clock: { en: since the collapse }
estimatedMinutes: 5
keyTasks: []
phases:
  - id: first
    title: { en: First }
    description: { en: Description. }
    patient:
      rhythmId: ${rhythmId}
      vitals: { spo2: 97, systolic: 120, diastolic: 80, rr: 14, etco2: 38 }
    tasks:
      - id: one-task
        label: { en: Task }
    transitions:
${transition}  - id: second
    title: { en: Second }
    description: { en: Description. }
    patient:
      rhythmId: ${rhythmId}
      vitals: { spo2: 97, systolic: 120, diastolic: 80, rr: 14, etco2: 38 }
    tasks: []
    transitions: []
extraTasks: []
`;
}

/** The codes of the validator, for the hand-written table of the page. */
export const ISSUE_CODES: readonly string[] = SCENARIO_ISSUE_CODES;

/**
 * The format page as the tests start with it: a line before and after the generated section, which
 * is empty, and the table of the validator codes. The codes of the table can be changed.
 */
export function formatPageFixture(codes: readonly string[] = ISSUE_CODES): string {
  const rows = codes.map((code) => `| \`${code}\` | error | A problem. |`).join("\n");
  return [
    "# Scenario file format",
    "",
    "Hand-written text before the section.",
    "",
    BEGIN_MARKER,
    "",
    END_MARKER,
    "",
    "## Validator codes",
    "",
    "| Code | Kind | What it means |",
    "| --- | --- | --- |",
    rows,
    "",
    "## After the table",
    "",
    "| `notACode` | in a table of another section |",
    "",
  ].join("\n");
}

/** A repository with one rhythm, one preset, one scenario and the English and Czech catalogues. */
export function fixtureFiles(): Record<string, string> {
  return {
    "scenarios/test-scenario.yaml": scenarioYaml(),
    "packages/physiology/data/rhythms/sinus.yaml": `# Source: test data.\n${rhythmYaml()}`,
    "packages/physiology/data/presets/quick.yaml": presetYaml(),
    "packages/i18n/locales/en/physiology.json": physiologyJson(),
    "packages/i18n/locales/cs/physiology.json": physiologyJson(),
    [FORMAT_PAGE_PATH]: formatPageFixture(),
    "docs/scenarios/examples/import-minimal.yaml": "# minimal\nschemaVersion: 1\n",
    "docs/scenarios/examples/full.yaml": "# full\nschemaVersion: 1\n",
  };
}

/** Formatter that leaves the source as it is. */
export function identityFormat(source: string): Promise<string> {
  return Promise.resolve(source);
}
