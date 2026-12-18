import { describe, expect, it } from "vitest";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { ASYSTOLE, SINUS_60, patientWith } from "../monitoring/patient.test-support.js";
import { rhythmClassOf, VTACH_ABOVE_BPM } from "./rhythm-class.js";

import type { RhythmClass } from "./rhythm-class.js";

/** A rhythm of the given generator and rate; the descriptor of the shock advisory is never read. */
function rhythmOf(generatorId: string, rateBpm: number | null, advisoryMv = 1.2): PatientRhythm {
  return PatientRhythmSchema.parse({
    ...SINUS_60,
    id: generatorId,
    generator: { id: generatorId, params: {} },
    rateBpm,
    shockAdvisory: { peakToPeakMv: advisoryMv, rateBpm: 60, qrsMs: 90, pulseless: false },
  });
}

function classOf(rhythm: PatientRhythm, flags = {}): RhythmClass {
  return rhythmClassOf(patientWith({ rhythm, flags }));
}

describe("MonitorB8 rhythm class of the derived arrhythmia alarms", () => {
  it("B8-ALM-060 the generator asystole is asystole", () => {
    expect(classOf(ASYSTOLE)).toBe("asystole");
  });

  it.each(["fibrillation", "polymorphic-vt"])(
    "B8-ALM-060 OQ-1261 the generator %s is a chaotic ventricular rhythm",
    (generator) => {
      expect(classOf(rhythmOf(generator, 300))).toBe("chaotic");
    },
  );

  it("B8-ALM-061 OQ-1261 a ventricular rhythm above 100 /min is a ventricular tachycardia, at 100 /min and below it is none (boundary 100 / 101)", () => {
    expect(VTACH_ABOVE_BPM).toBe(100);
    expect(classOf(rhythmOf("ventricular", 101))).toBe("ventricularTachycardia");
    expect(classOf(rhythmOf("ventricular", 100))).toBe("none");
    expect(classOf(rhythmOf("ventricular", 99))).toBe("none");
    expect(classOf(rhythmOf("ventricular", 0))).toBe("none");
  });

  it("B8-ALM-061 a ventricular rhythm without a rate is none", () => {
    expect(classOf(rhythmOf("ventricular", null))).toBe("none");
  });

  it.each(["sinus", "svt", "atrial-fibrillation", "paced", "av-block-3", "pea", "junctional"])(
    "B8-ALM-061 the generator %s raises no arrhythmia alarm whatever its rate",
    (generator) => {
      expect(classOf(rhythmOf(generator, 220))).toBe("none");
    },
  );

  it("B8-ALM-060 a patient who is not there has no class", () => {
    expect(rhythmClassOf(undefined)).toBe("none");
  });

  it("B8-ALM-065 the noise and motion flags of the snapshot change no class", () => {
    const noisy = { ecgNoise: true, motion: true };
    expect(classOf(SINUS_60, noisy)).toBe("none");
    expect(classOf(ASYSTOLE, noisy)).toBe("asystole");
    expect(classOf(rhythmOf("fibrillation", 300), noisy)).toBe("chaotic");
  });

  it("B8-ALM-066 a fine VF is a chaotic ventricular rhythm and never asystole, whatever the advisory descriptor says", () => {
    expect(classOf(rhythmOf("fibrillation", 300, 0.05))).toBe("chaotic");
    expect(classOf(rhythmOf("fibrillation", 300, 0))).toBe("chaotic");
  });
});
