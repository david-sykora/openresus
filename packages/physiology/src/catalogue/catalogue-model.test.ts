import { describe, expect, it } from "vitest";

import { PatientSnapshotSchema } from "@openresus/protocol";

import { applyCommand } from "../apply-command.js";
import { fixtureContext, presetId, rhythmId, sinusPatient } from "../fixtures.test-support.js";
import { createSnapshot } from "../snapshot.js";
import { createPatientCatalogue } from "./create-patient-catalogue.js";

import type { PatientCatalogue } from "../catalogue.js";
import type { PatientContext } from "../context.js";

const catalogue = createPatientCatalogue();

function realContext(): PatientContext {
  return { ...fixtureContext().context, catalogue };
}

describe("the generated catalogue in the patient model", () => {
  it("is accepted where the model needs a PatientCatalogue", () => {
    const asModelCatalogue: PatientCatalogue = catalogue;

    expect(asModelCatalogue.rhythm(rhythmId("sinus"))?.defaultAmplitudeMv).toBe(1);
    expect(asModelCatalogue.preset(presetId("normal"))?.vitals.hr).toBe(80);
  });

  it("gives every rhythm a valid snapshot when it is set, with hr equal to the rate if perfusing", () => {
    for (const rhythm of catalogue.rhythms) {
      const next = applyCommand(
        sinusPatient(),
        { type: "setRhythm", rhythmId: rhythm.id },
        realContext(),
      );
      const snapshot = createSnapshot(next, 0);

      expect(PatientSnapshotSchema.safeParse(snapshot).success).toBe(true);
      expect(snapshot.rhythm.id).toBe(rhythm.id);
      expect(snapshot.rhythm.shockAdvisory).toEqual(rhythm.shockAdvisory);
      expect(snapshot.rhythm.generator).toEqual(rhythm.generator);
      if (rhythm.category === "perfusing") {
        expect(snapshot.vitals.hr).toBe(rhythm.defaultRateBpm);
        expect(snapshot.flags.pulsePresent).toBe(true);
      } else {
        expect(snapshot.flags.pulsePresent).toBe(false);
        expect(snapshot.vitals.hr).toBe(rhythm.id === "pea" ? 80 : 0);
      }
    }
  });

  it("gives no pulse and no pressure for the pulseless rhythms", () => {
    const next = applyCommand(
      sinusPatient(),
      { type: "setRhythm", rhythmId: rhythmId("vt-pulseless") },
      realContext(),
    );
    const { vitals } = createSnapshot(next, 0);

    expect(vitals).toMatchObject({ spo2: null, systolic: null, diastolic: null, mean: null });
  });

  it("applies the Normal preset to a patient in VF", () => {
    const vf = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("vf"), transitionMs: 0 },
      realContext(),
    );
    const normal = applyCommand(
      vf,
      { type: "applyPreset", presetId: presetId("normal"), transitionMs: 0 },
      realContext(),
    );
    const snapshot = createSnapshot(normal, 0);

    expect(snapshot.rhythm.id).toBe("sinus");
    expect(snapshot.rhythm.rateBpm).toBe(80);
    expect(snapshot.vitals).toMatchObject({
      hr: 80,
      spo2: 98,
      etco2: 38,
      rr: 16,
      systolic: 120,
      diastolic: 80,
      mean: 93,
    });
    expect(snapshot.flags.pulsePresent).toBe(true);
  });

  it("applies the ROSC preset with the rhythm rate and the heart rate in agreement", () => {
    const vf = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("vf"), transitionMs: 0 },
      realContext(),
    );
    const rosc = applyCommand(
      vf,
      { type: "applyPreset", presetId: presetId("rosc"), transitionMs: 0 },
      realContext(),
    );
    const snapshot = createSnapshot(rosc, 0);

    expect(snapshot.rhythm.rateBpm).toBe(100);
    expect(snapshot.vitals).toMatchObject({
      hr: 100,
      spo2: 92,
      etco2: 35,
      rr: 20,
      systolic: 90,
      diastolic: 60,
      mean: 70,
    });
  });

  it.each(["pea", "pvt", "vf", "asystole"])(
    "makes the %s preset pulseless with all vitals 0 except the PEA rate",
    (name) => {
      const next = applyCommand(
        sinusPatient(),
        { type: "applyPreset", presetId: presetId(name), transitionMs: 0 },
        realContext(),
      );
      const snapshot = createSnapshot(next, 0);

      expect(snapshot.flags.pulsePresent).toBe(false);
      expect(snapshot.vitals.hr).toBe(name === "pea" ? 80 : 0);
      expect(snapshot.vitals.rr).toBe(0);
      expect(snapshot.vitals.etco2).toBe(0);
    },
  );

  it("steps a Normal patient with Worsening and then Improving back to Normal", () => {
    const worse = applyCommand(
      sinusPatient(),
      { type: "applyPreset", presetId: presetId("worsening"), transitionMs: 0 },
      realContext(),
    );
    const back = applyCommand(
      worse,
      { type: "applyPreset", presetId: presetId("improving"), transitionMs: 0 },
      realContext(),
    );

    expect(createSnapshot(worse, 0).vitals).toMatchObject({
      hr: 85,
      rr: 18,
      systolic: 115,
      diastolic: 75,
    });
    expect(createSnapshot(back, 0).vitals).toMatchObject({
      hr: 80,
      rr: 16,
      systolic: 120,
      diastolic: 80,
    });
  });
});
