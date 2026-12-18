import { describe, expect, it } from "vitest";

import { applyCommand } from "./apply-command.js";
import {
  fixtureCatalogue,
  fixtureContext,
  presetId,
  rhythmId,
  sinusPatient,
} from "./fixtures.test-support.js";
import { createSnapshot } from "./snapshot.js";

import type { PatientCatalogue, PresetDefinition } from "./catalogue.js";
import type { PatientContext } from "./context.js";

function catalogueWith(preset: PresetDefinition): PatientCatalogue {
  const base = fixtureCatalogue();
  return {
    rhythm: (id) => base.rhythm(id),
    preset: (id) => (id === preset.id ? preset : base.preset(id)),
  };
}

function contextWith(preset: PresetDefinition): PatientContext {
  return { ...fixtureContext().context, catalogue: catalogueWith(preset) };
}

const WORSENING: PresetDefinition = {
  id: presetId("test-worsening"),
  vitals: {},
  vitalSteps: { hr: 5, rr: 2, systolic: -5, diastolic: -5 },
};

describe("applyCommand applyPreset with relative steps", () => {
  it("moves the vitals by the steps over the transition time", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: WORSENING.id, transitionMs: 10_000 },
      contextWith(WORSENING),
    );

    expect(createSnapshot(next, 0).vitals).toMatchObject({ hr: 80, rr: 16, systolic: 120 });
    expect(createSnapshot(next, 10_000).vitals).toMatchObject({
      hr: 85,
      rr: 18,
      systolic: 115,
      diastolic: 75,
    });
  });

  it("derives the mean pressure from the stepped systolic and diastolic pressures", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: WORSENING.id, transitionMs: 0 },
      contextWith(WORSENING),
    );

    // round((115 + 2 * 75) / 3) = 88
    expect(createSnapshot(next, 0).vitals.mean).toBe(88);
  });

  it("adds up when the preset is applied twice", () => {
    const context = contextWith(WORSENING);
    const command = { type: "applyPreset", presetId: WORSENING.id, transitionMs: 0 } as const;

    const next = applyCommand(applyCommand(sinusPatient(), command, context), command, context);

    expect(createSnapshot(next, 0).vitals).toMatchObject({ hr: 90, rr: 20, systolic: 110 });
  });

  it("steps from the end of a running trend, so quick repeated steps are not lost", () => {
    const context = contextWith(WORSENING);
    const command = { type: "applyPreset", presetId: WORSENING.id, transitionMs: 10_000 } as const;

    const next = applyCommand(applyCommand(sinusPatient(), command, context), command, context);

    expect(createSnapshot(next, 10_000).vitals.hr).toBe(90);
  });

  it("keeps the rhythm and the flags of a preset that only has steps", () => {
    const state = sinusPatient();

    const next = applyCommand(
      state,
      { type: "applyPreset", presetId: WORSENING.id, transitionMs: 0 },
      contextWith(WORSENING),
    );

    expect(next.rhythm.id).toBe(state.rhythm.id);
    expect(next.rhythm.seed).toBe(state.rhythm.seed);
    expect(next.flags).toEqual(state.flags);
  });

  it("applies the steps on top of the vitals the preset states", () => {
    const preset: PresetDefinition = {
      id: presetId("test-both"),
      vitals: { hr: 100 },
      vitalSteps: { hr: -5 },
    };

    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: preset.id, transitionMs: 0 },
      contextWith(preset),
    );

    expect(createSnapshot(next, 0).vitals.hr).toBe(95);
  });
});

describe("applyCommand applyPreset with a rhythm rate", () => {
  it("starts the preset's rhythm at the preset's rate", () => {
    const preset: PresetDefinition = {
      id: presetId("test-fast"),
      rhythmId: rhythmId("sinus"),
      rateBpm: 100,
      vitals: { hr: 100 },
    };

    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: preset.id, transitionMs: 0 },
      contextWith(preset),
    );

    expect(next.rhythm.rateBpm).toBe(100);
    expect(next.rhythm.shockAdvisory.rateBpm).toBe(100);
  });

  it("uses the rhythm's default rate when the preset gives none", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      fixtureContext().context,
    );

    expect(next.rhythm.rateBpm).toBe(80);
  });
});
