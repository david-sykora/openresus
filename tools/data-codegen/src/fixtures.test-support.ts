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

/** A repository with one rhythm, one preset, one scenario and the English and Czech catalogues. */
export function fixtureFiles(): Record<string, string> {
  return {
    "scenarios/test-scenario.yaml": scenarioYaml(),
    "packages/physiology/data/rhythms/sinus.yaml": `# Source: test data.\n${rhythmYaml()}`,
    "packages/physiology/data/presets/quick.yaml": presetYaml(),
    "packages/i18n/locales/en/physiology.json": physiologyJson(),
    "packages/i18n/locales/cs/physiology.json": physiologyJson(),
  };
}

/** Formatter that leaves the source as it is. */
export function identityFormat(source: string): Promise<string> {
  return Promise.resolve(source);
}
