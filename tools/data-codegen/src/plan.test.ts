import { describe, expect, it } from "vitest";

import { fixtureFiles, identityFormat, presetYaml, rhythmYaml } from "./fixtures.test-support.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { PRESETS_OUTPUT, RHYTHMS_OUTPUT, planCatalogue } from "./plan.js";

const RHYTHM_FILE = "packages/physiology/data/rhythms/sinus.yaml";
const PRESET_FILE = "packages/physiology/data/presets/quick.yaml";

async function problemsFor(files: Record<string, string>): Promise<readonly string[]> {
  const plan = await planCatalogue(createMemorySystem(files), identityFormat);
  return plan.kind === "problems" ? plan.problems : [];
}

describe("planCatalogue", () => {
  it("renders the two generated modules from valid data", async () => {
    const plan = await planCatalogue(createMemorySystem(fixtureFiles()), identityFormat);

    expect(plan.kind).toBe("ready");
    if (plan.kind === "ready") {
      expect(plan.files.map((file) => file.path)).toEqual([RHYTHMS_OUTPUT, PRESETS_OUTPUT]);
      expect(plan.rhythmCount).toBe(1);
      expect(plan.presetCount).toBe(1);
      expect(plan.files[0]?.source).toContain('"id":"sinus"');
      expect(plan.files[1]?.source).toContain('"id":"normal"');
    }
  });

  it("reports an unknown label key of a rhythm", async () => {
    const files = {
      ...fixtureFiles(),
      [RHYTHM_FILE]: rhythmYaml("sinus", "physiology.rhythm.notThere"),
    };

    expect(await problemsFor(files)).toEqual([
      "packages/i18n/locales/cs/physiology.json: no message for label key 'physiology.rhythm.notThere'",
      "packages/i18n/locales/en/physiology.json: no message for label key 'physiology.rhythm.notThere'",
    ]);
  });

  it("reports an unknown label key of a preset", async () => {
    const files = {
      ...fixtureFiles(),
      [PRESET_FILE]: presetYaml("normal", "sinus", "physiology.preset.notThere"),
    };

    expect(await problemsFor(files)).toHaveLength(2);
  });

  it("reports an entry that violates its schema", async () => {
    const files = { ...fixtureFiles(), [RHYTHM_FILE]: rhythmYaml("Bad_Id") };

    const problems = await problemsFor(files);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(
      /^packages\/physiology\/data\/rhythms\/sinus\.yaml: entry 1 \(Bad_Id\): id: /u,
    );
  });

  it("reports a rhythm id used in two files", async () => {
    const files = {
      ...fixtureFiles(),
      "packages/physiology/data/rhythms/other.yaml": rhythmYaml(
        "sinus",
        "physiology.rhythm.asystole",
      ),
    };

    expect(await problemsFor(files)).toEqual(["duplicate rhythm id 'sinus'"]);
  });

  it("reports a preset that names an unknown rhythm", async () => {
    const files = { ...fixtureFiles(), [PRESET_FILE]: presetYaml("normal", "missing") };

    expect(await problemsFor(files)).toEqual(["preset 'normal': unknown rhythm 'missing'"]);
  });

  it("reports missing rhythm and preset folders", async () => {
    const files = {
      "packages/i18n/locales/en/physiology.json": "{}",
    };

    expect(await problemsFor(files)).toEqual([
      "packages/physiology/data/rhythms: no .yaml files found",
      "packages/physiology/data/presets: no .yaml files found",
    ]);
  });
});
