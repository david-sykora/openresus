import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS } from "@openresus/protocol";
import type { EcgPathologyPresetId } from "@openresus/protocol";

import { isLimbLead } from "../ecg-lead.js";
import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { PRESET_IDS } from "./layer-fixtures.test-support.js";
import { contextOf } from "./preset-context.test-support.js";
import { READING_LEADS } from "./preset-readings.test-support.js";
import { PRESET_TARGETS, stToleranceMm } from "./preset-targets.js";
import { leadOf } from "./rule.test-support.js";

import type { ChestLead, EcgLead } from "../ecg-lead.js";

/**
 * The V1 to V4 depression targets of the four presets that draw a depression are
 * deepened, so that the drawn total at J is what the preset means. The tolerance below holds for them too.
 *
 * The ST change at J of every lead of every preset is within the tolerance of the preset
 * data at the default ST value and at the minimum and maximum of the range (the acute stage for a
 * STEMI preset); the presets without an ST value are measured in their natural state. The
 * normal J offset of a deepened lead does not scale with the ST value; the rest of its target does.
 */

interface StCase {
  readonly id: EcgPathologyPresetId;
  readonly stMm: number | undefined;
  readonly label: string;
}

function casesOf(id: EcgPathologyPresetId): readonly StCase[] {
  const { [id]: info } = ECG_PATHOLOGY_PRESETS;
  if (info.st === null) {
    return [{ id, stMm: undefined, label: "its natural state" }];
  }
  return [
    { id, stMm: info.st.defaultMm, label: `the default ST value ${String(info.st.defaultMm)} mm` },
    { id, stMm: info.st.minMm, label: `the minimum ST value ${String(info.st.minMm)} mm` },
    { id, stMm: info.st.maxMm, label: `the maximum ST value ${String(info.st.maxMm)} mm` },
  ];
}

/** The normal J offset of a lead in millimetres: 0 for a limb lead and for a preset without one. */
function offsetOf(offsets: Readonly<Record<ChestLead, number>> | undefined, lead: EcgLead): number {
  if (offsets === undefined || isLimbLead(lead)) {
    return 0;
  }
  const { [lead]: offsetMm } = offsets;
  return offsetMm;
}

describe("preset ST", () => {
  it.each(PRESET_IDS.flatMap(casesOf).map((entry) => [entry.id, entry.label, entry] as const))(
    "%s: ST at J of every lead is within 0.25 mm + 5 %% of the target at %s",
    (_id, _label, entry) => {
      const { [entry.id]: target } = PRESET_TARGETS.presets;
      const context = contextOf(entry.id, entry.stMm === undefined ? {} : { stMm: entry.stMm });
      const factor =
        target.defaultStMm === null || entry.stMm === undefined
          ? 1
          : entry.stMm / target.defaultStMm;

      for (const lead of READING_LEADS) {
        const { [lead]: targetMm } = target.stAtJMm;
        const offsetMm = offsetOf(target.normalJOffsetMm, lead);
        const expectedMm = (targetMm - offsetMm) * factor + offsetMm;
        const measured = leadOf(context.change, lead);

        expect(
          Math.abs(measured - expectedMm),
          `${lead} measured ${measured.toFixed(3)} mm, target ${expectedMm.toFixed(3)} mm`,
        ).toBeLessThanOrEqual(stToleranceMm(PRESET_TARGETS, expectedMm));
      }
    },
  );

  it("reads the tolerance of the preset data: 0.25 mm + 5 % of the target", () => {
    expect(stToleranceMm(PRESET_TARGETS, 0)).toBeCloseTo(0.25, 12);
    expect(stToleranceMm(PRESET_TARGETS, 4.5)).toBeCloseTo(0.475, 12);
    expect(stToleranceMm(PRESET_TARGETS, -2)).toBeCloseTo(0.35, 12);
  });

  it("measures the STEMI presets in the stage acute and the others in their natural state", () => {
    expect(contextOf("stemiInferiorRca").stage).toBe("acute");
    expect(contextOf("deWinter").stage).toBeNull();
    expect(contextOf("wellensA").stMm).toBeNull();
  });
});

/** A lead and a level in millimetres. */
type LeadLevel = readonly [EcgLead, number];

/**
 * The normal template's reference J level in millimetres (twelve-lead.md section 4): the levels
 * the deepened targets were computed against.
 */
const NORMAL_J_REFERENCE_MM: ReadonlyMap<EcgLead, number> = new Map<EcgLead, number>([
  ["V1", 0.55],
  ["V2", 0.86],
  ["V3", 0.81],
  ["V4", 0.4],
  ["V5", 0.08],
  ["V6", -0.13],
]);

/**
 * The intended total ST at J of the deepened presets in millimetres (acute stage, default ST
 * value; table C1).
 */
const INTENDED_TOTALS_MM: readonly (readonly [EcgPathologyPresetId, readonly LeadLevel[]])[] = [
  [
    "stemiPosterior",
    [
      ["V1", -1],
      ["V2", -1.99],
      ["V3", -1.49],
      ["V4", -0.5],
    ],
  ],
  [
    "stemiInferiorRca",
    [
      ["V1", -0.5],
      ["V2", -0.99],
      ["V3", -1.18],
      ["V4", -0.5],
    ],
  ],
  [
    "stemiInferolateralLcx",
    [
      ["V1", -1],
      ["V2", -1.99],
      ["V3", -1.98],
      ["V4", -0.5],
    ],
  ],
  [
    "deWinter",
    [
      ["V1", -0.94],
      ["V2", -2.14],
      ["V3", -2.19],
      ["V4", -2.35],
      ["V5", -1.93],
      ["V6", -1.37],
    ],
  ],
];

describe("deepened depression targets", () => {
  it.each(INTENDED_TOTALS_MM)(
    "%s: the stAtJMm of V1 to V4 is the intended total minus the normal J level, rounded to 0.05 mm",
    (id, totals) => {
      const { [id]: target } = PRESET_TARGETS.presets;

      for (const [lead, totalMm] of totals) {
        const normalMm = NORMAL_J_REFERENCE_MM.get(lead) ?? Number.NaN;
        const { [lead]: stAtJMm } = target.stAtJMm;

        expect(stAtJMm, `${id} ${lead}`).toBeCloseTo(
          Math.round((totalMm - normalMm) / 0.05) * 0.05,
          9,
        );
      }
    },
  );

  it.each(INTENDED_TOTALS_MM)(
    "%s: the drawn total at J in the leads with an intended total is within 0.25 mm + 5 % of it",
    (id, totals) => {
      const context = contextOf(id);

      for (const [lead, totalMm] of totals) {
        const drawn = leadValue(context.reading, lead).stJMm;

        expect(
          Math.abs(drawn - totalMm),
          `${id} ${lead} drawn ${drawn.toFixed(2)} mm`,
        ).toBeLessThanOrEqual(stToleranceMm(PRESET_TARGETS, totalMm));
      }
    },
  );

  it("draws a depression of 2 mm in V3 of de Winter and in V2 of the posterior preset", () => {
    const deWinter = leadValue(contextOf("deWinter").reading, "V3").stJMm;
    const posterior = leadValue(contextOf("stemiPosterior").reading, "V2").stJMm;

    expect(deWinter).toBeLessThanOrEqual(-1.95);
    expect(posterior).toBeLessThanOrEqual(-1.95);
  });

  it.each([
    ["stemiPosterior", "V2"],
    ["deWinter", "V3"],
  ] as const)(
    "%s: the drawn depression at J in the reference lead %s is the ST value set at the default and grows in proportion to it over the whole range",
    (id, lead) => {
      const {
        [id]: { st },
      } = ECG_PATHOLOGY_PRESETS;
      const defaultMm = st.defaultMm;
      const atDefault = leadValue(contextOf(id).reading, lead).stJMm;
      const values = [st.minMm, 1, 3, st.maxMm];

      expect(Math.abs(atDefault + defaultMm)).toBeLessThanOrEqual(
        stToleranceMm(PRESET_TARGETS, defaultMm),
      );
      for (const stMm of values) {
        const drawn = leadValue(contextOf(id, { stMm }).reading, lead).stJMm;
        const expectedMm = (atDefault * stMm) / defaultMm;

        expect(drawn, `${id} ${lead} at ${String(stMm)} mm`).toBeLessThan(0);
        expect(
          Math.abs(drawn - expectedMm),
          `${id} ${lead} at ${String(stMm)} mm drawn ${drawn.toFixed(2)} mm`,
        ).toBeLessThanOrEqual(stToleranceMm(PRESET_TARGETS, expectedMm));
      }
    },
  );

  it.each(INTENDED_TOTALS_MM)(
    "%s: the drawn total at J scales with the ST value like the intended total, at the minimum and the maximum",
    (id, totals) => {
      const {
        [id]: { st },
      } = ECG_PATHOLOGY_PRESETS;
      const defaultMm = st?.defaultMm ?? 1;

      for (const stMm of [st?.minMm ?? 0, st?.maxMm ?? 0]) {
        const context = contextOf(id, { stMm });

        for (const [lead, totalMm] of totals) {
          const expectedMm = (totalMm * stMm) / defaultMm;
          const drawn = leadValue(context.reading, lead).stJMm;

          expect(
            Math.abs(drawn - expectedMm),
            `${id} ${lead} at ${String(stMm)} mm drawn ${drawn.toFixed(2)} mm`,
          ).toBeLessThanOrEqual(stToleranceMm(PRESET_TARGETS, expectedMm));
        }
      }
    },
  );

  it("does not deepen the NSTE presets and the V3 of the right-ventricular inferior preset", () => {
    const { nsteLateral, nsteInferior, diffuseSubendocardial, stemiInferiorRcaRv } =
      PRESET_TARGETS.presets;

    expect(nsteLateral.stAtJMm).toMatchObject({ V3: -0.5, V4: -1.5, V5: -1.5, V6: -1 });
    expect(nsteInferior.stAtJMm).toMatchObject({ V4: -0.5, V5: -0.5, V6: -0.5 });
    expect(diffuseSubendocardial.stAtJMm).toMatchObject({ V3: -1.5, V4: -2.5, V5: -2.5, V6: -2 });
    expect(stemiInferiorRcaRv.stAtJMm.V3).toBe(-0.3);
  });
});
