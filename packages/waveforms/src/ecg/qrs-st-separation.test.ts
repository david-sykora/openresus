import { describe, expect, it } from "vitest";

import { templateById } from "./beat-templates.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { projectOnLead } from "./heart-vector.js";
import { J_UPSTROKE_MS } from "./measure/beat-measures.test-support.js";
import { pulseValue } from "./pulse-shape.js";

import type { BeatTemplateId } from "./beat-template.js";

/**
 * Most the ST pulses may show in any lead 8 ms before J, where the QRS is read to: half of the
 * 0.1 mV a normal r must reach, in millivolts.
 */
const MAX_ST_IN_QRS_MV = 0.05;

/**
 * The narrow and bundle-branch templates. The ST pulses are anchored at J, so the QRS duration
 * does not change the check.
 */
const TEMPLATE_IDS: readonly BeatTemplateId[] = [
  "normal",
  "junctional",
  "flutter-conducted",
  "bundle-branch-block",
  "right-bundle-branch-block",
];

/** The J level pulses: wave t, anchored at the end of the QRS, centred before the T wave (100 ms). */
function stPulsesOf(id: BeatTemplateId): ReturnType<typeof templateById>["pulses"] {
  return templateById(id).pulses.filter(
    (pulse) => pulse.wave === "t" && pulse.anchor === "qrsEnd" && pulse.centre <= 100,
  );
}

describe("the QRS is read where the ST segment has not started yet", () => {
  it.each(TEMPLATE_IDS.map((id) => [id] as const))(
    "shows less than 0.05 mV of the ST pulses of %s in any lead 8 ms before J, and the step is over 8 ms after J",
    (id) => {
      const pulses = stPulsesOf(id);
      expect(pulses.length).toBeGreaterThan(0);

      for (const lead of ECG_LEADS) {
        const level = (offsetMs: number): number =>
          pulses.reduce(
            (sum, pulse) =>
              sum +
              pulseValue(
                { centreMs: pulse.centre, riseMs: pulse.rise, fallMs: pulse.fall },
                offsetMs,
              ) *
                projectOnLead(pulse.vector, lead),
            0,
          );

        expect(Math.abs(level(-J_UPSTROKE_MS)), `${id} ${lead} at J - 8 ms`).toBeLessThan(
          MAX_ST_IN_QRS_MV,
        );
        expect(Math.abs(level(8) - level(20)), `${id} ${lead} J + 8 to J + 20`).toBeLessThan(
          MAX_ST_IN_QRS_MV,
        );
      }
    },
  );
});
