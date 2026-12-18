import { describe, expect, it } from "vitest";

import { STEMI_PRESETS } from "@openresus/protocol";

import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { PRESET_IDS } from "./layer-fixtures.test-support.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";
import { contextOf } from "./preset-context.test-support.js";
import { READING_LEADS } from "./preset-readings.test-support.js";
import { PRESET_TARGETS, tToleranceMm } from "./preset-targets.js";
import {
  riseAboveStOutcome,
  targetLeadOutcome,
  targetLeadsOf,
  unlistedLeadsOutcome,
} from "./t-target-rules.test-support.js";

import type { EcgLead } from "../ecg-lead.js";

/**
 * The T peak targets of the presets without stages (twelve-lead.md section 5.3) are met
 * within 1.0 mm + 15 % of the target, and the leads without a target stay within 1 mm of the
 * T peak of the normal template.
 */

/** The NSTE presets, whose T targets are read at J + 198 ms. */
const NSTE_IDS = ["nsteLateral", "nsteInferior", "diffuseSubendocardial"] as const;

/** The six limb leads in the order of the identities. */
const LIMB: readonly EcgLead[] = ["I", "II", "III", "aVR", "aVL", "aVF"];

/** The T targets of the NSTE preset in millimetres, empty for a lead without one. */
function nsteTargets(id: (typeof NSTE_IDS)[number]): ReadonlyMap<EcgLead, number> {
  const { [id]: target } = PRESET_TARGETS.presets;
  return new Map(
    READING_LEADS.flatMap((lead): readonly (readonly [EcgLead, number])[] => {
      const { [lead]: mm } = target.group === "stemi" ? {} : target.tPeakMm;
      return mm === undefined ? [] : [[lead, mm]];
    }),
  );
}

const NON_STEMI_IDS = PRESET_IDS.filter((id) => !STEMI_PRESETS.some((stemi) => stemi === id));

describe("preset T", () => {
  it("reads the tolerance of the preset data: 1.0 mm + 15 % of the target", () => {
    expect(tToleranceMm(PRESET_TARGETS, 0)).toBeCloseTo(1, 12);
    expect(tToleranceMm(PRESET_TARGETS, 12)).toBeCloseTo(2.8, 12);
    expect(tToleranceMm(PRESET_TARGETS, -6)).toBeCloseTo(1.9, 12);
  });

  it.each(NON_STEMI_IDS)("%s: every T peak target is met within its tolerance", (id) => {
    const context = contextOf(id);

    const leads = targetLeadsOf(context);
    expect(leads.length).toBeGreaterThan(0);
    for (const lead of leads) {
      const verdict = targetLeadOutcome(context, lead);
      expect(verdict.ok, verdict.detail).toBe(true);
    }
  });

  it.each(NON_STEMI_IDS)(
    "%s: the leads without a target are within 1 mm of the normal template's T peak",
    (id) => {
      const verdict = unlistedLeadsOutcome(contextOf(id));

      expect(verdict.ok, verdict.detail).toBe(true);
    },
  );

  it("reads the aVR target of diffuseSubendocardial (+0.5 mm) from the preset data and checks it", () => {
    const context = contextOf("diffuseSubendocardial");

    expect(
      PRESET_TARGETS.presets.diffuseSubendocardial.group === "stemi"
        ? undefined
        : PRESET_TARGETS.presets.diffuseSubendocardial.tPeakMm.aVR,
    ).toBe(0.5);
    expect(targetLeadsOf(context)).toContain("aVR");
    expect(targetLeadOutcome(context, "aVR").ok).toBe(true);
  });

  it("has T peak targets for the seven presets without stages and none for a STEMI preset", () => {
    expect(NON_STEMI_IDS).toHaveLength(7);
    expect(targetLeadsOf(contextOf("stemiInferiorRca"))).toEqual([]);
    expect(targetLeadsOf(contextOf("wellensB"))).toEqual(["V1", "V2", "V3", "V4", "V5"]);
  });
});

describe("NSTE T targets are read at J + 198 ms", () => {
  it.each(NSTE_IDS)(
    "%s: the six limb targets satisfy Einthoven's and Goldberger's identities",
    (id) => {
      const targets = nsteTargets(id);
      const t = (lead: EcgLead): number => targets.get(lead) ?? Number.NaN;

      expect(LIMB.every((lead) => targets.has(lead))).toBe(true);
      expect(t("III")).toBeCloseTo(t("II") - t("I"), 9);
      expect(t("aVR")).toBeCloseTo(-(t("I") + t("II")) / 2, 9);
      expect(t("aVL")).toBeCloseTo(t("I") - t("II") / 2, 9);
      expect(t("aVF")).toBeCloseTo(t("II") - t("I") / 2, 9);
    },
  );

  it.each(NSTE_IDS)(
    "%s: every T target, limb and chest, positive and negative, is read at J + 198 ms within 1.0 mm + 15 %%",
    (id) => {
      const context = contextOf(id);

      for (const [lead, targetMm] of nsteTargets(id)) {
        const { tAtTpMm } = leadValue(context.reading, lead);

        expect(
          Math.abs(tAtTpMm - targetMm),
          `${lead} read ${tAtTpMm.toFixed(2)} mm, target ${targetMm.toFixed(2)} mm`,
        ).toBeLessThanOrEqual(tToleranceMm(PRESET_TARGETS, targetMm));
        expect(targetLeadOutcome(context, lead).detail).toContain("T at J + 198 ms");
      }
    },
  );

  it.each(NSTE_IDS)("%s has exactly one T pulse", (id) => {
    const { [id]: data } = ACS_LAYER_TABLE;

    expect(data.natural?.t?.pulses).toHaveLength(1);
  });

  it("reads the other presets at the T peak", () => {
    const context = contextOf("wellensB");

    expect(targetLeadOutcome(context, "V3").detail).toContain("T peak");
    expect(targetLeadOutcome(context, "V3").detail).not.toContain("J + 198");
  });
});

describe("the T wave of nsteLateral over its ST range", () => {
  /** The deepest T at J + 198 ms that a lateral NSTE pattern may draw, in millimetres. */
  const DEEPEST_T_MM = -4;

  it("draws no T at J + 198 ms deeper than -4 mm in any lead at the maximum of the ST range of the preset data", () => {
    const { stRangeMm } = PRESET_TARGETS.presets.nsteLateral;
    const [, maxMm] = stRangeMm ?? [0, 0];
    const context = contextOf("nsteLateral", { stMm: maxMm });

    for (const lead of READING_LEADS) {
      const { tAtTpMm } = leadValue(context.reading, lead);

      expect(tAtTpMm, `${lead} at ${String(maxMm)} mm`).toBeGreaterThanOrEqual(DEEPEST_T_MM);
    }
  });

  it("ends the ST range of the preset data at 2 mm, where the limb T waves are still one-phased", () => {
    expect(PRESET_TARGETS.presets.nsteLateral.stRangeMm).toEqual([0.5, 2, 0.5]);
  });
});

describe("Wellens A rises above the ST before it inverts", () => {
  it.each(["V2", "V3"] as const)(
    "wellensA %s: the positive part of the biphasic T rises at least 1.0 mm above the total ST at J",
    (lead) => {
      const verdict = riseAboveStOutcome(contextOf("wellensA"), lead);

      expect(verdict.ok, verdict.detail).toBe(true);
    },
  );

  it("wellensA meets the section 5.3 targets of V2 to V4 and the depth at J + 198 ms", () => {
    const context = contextOf("wellensA");

    for (const lead of ["V2", "V3", "V4"] as const) {
      const verdict = targetLeadOutcome(context, lead);
      expect(verdict.ok, verdict.detail).toBe(true);
    }
  });
});
