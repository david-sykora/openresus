import { describe, expect, it } from "vitest";

import type { EcgPathologyPresetId } from "@openresus/protocol";

import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { ANCHOR_RULES } from "./anchor-rules.test-support.js";
import { PRESET_IDS } from "./layer-fixtures.test-support.js";
import { contextOf } from "./preset-context.test-support.js";
import { leadOf } from "./rule.test-support.js";

/**
 * Every rule of the anchor table of twelve-lead.md section 5.4 holds for its preset at the
 * default ST value (the acute stage of a STEMI preset): one test case per preset and rule.
 */

/** The number of rules in the entry of each preset in section 5.4 (a rule with "and" counts for each statement). */
const RULE_COUNTS: Readonly<Record<EcgPathologyPresetId, number>> = {
  stemiProximalLad: 4,
  stemiAnteroseptal: 4,
  stemiAnterolateral: 2,
  stemiHighLateral: 3,
  stemiInferiorRca: 3,
  stemiInferiorRcaRv: 4,
  stemiInferolateralLcx: 4,
  stemiPosterior: 4,
  deWinter: 3,
  hyperacuteT: 4,
  wellensA: 4,
  wellensB: 4,
  nsteLateral: 4,
  nsteInferior: 3,
  diffuseSubendocardial: 3,
};

describe("anchors", () => {
  it.each(PRESET_IDS)("%s has every rule of section 5.4", (id) => {
    const { [id]: rules } = ANCHOR_RULES;

    const { [id]: count } = RULE_COUNTS;

    expect(rules).toHaveLength(count);
    expect(new Set(rules.map((rule) => rule.name)).size).toBe(rules.length);
  });

  for (const id of PRESET_IDS) {
    const { [id]: rules } = ANCHOR_RULES;
    for (const rule of rules) {
      it(`${id}: ${rule.name}`, () => {
        const verdict = rule.check(contextOf(id));

        expect(verdict.ok, verdict.detail).toBe(true);
      });
    }
  }
});

describe("anchors after the data change", () => {
  it("the Kosuge ratio of the V3 depression to the III elevation is 1.00 for the RCA and 2.80 for the LCx on the change", () => {
    const rca = contextOf("stemiInferiorRca").change;
    const lcx = contextOf("stemiInferolateralLcx").change;

    expect(-leadOf(rca, "V3") / leadOf(rca, "III")).toBeGreaterThanOrEqual(0.5);
    expect(-leadOf(rca, "V3") / leadOf(rca, "III")).toBeLessThanOrEqual(1.2);
    expect(-leadOf(lcx, "V3") / leadOf(lcx, "III")).toBeGreaterThan(1.2);
    expect(-leadOf(rca, "V3") / leadOf(rca, "III")).toBeCloseTo(1, 1);
    expect(-leadOf(lcx, "V3") / leadOf(lcx, "III")).toBeCloseTo(2.8, 1);
  });

  it("de Winter V1 to V6 stay within the 1 to 3 mm of the anchor with -3.0 mm in V2 and V3", () => {
    const { change } = contextOf("deWinter");

    for (const lead of ["V1", "V2", "V3", "V4", "V5", "V6"] as const) {
      expect(leadOf(change, lead), lead).toBeGreaterThanOrEqual(-3.05);
      expect(leadOf(change, lead), lead).toBeLessThanOrEqual(-1);
    }
    expect(leadOf(change, "V3")).toBeCloseTo(-3, 1);
  });

  it.each([
    ["nsteLateral", ["V4", "V5", "V6"]],
    ["nsteInferior", ["III", "aVF"]],
  ] as const)(
    "%s: the anchor T inverted reads the signal at J + 198 ms, which is at most -1 mm in %s",
    (id, leads) => {
      const context = contextOf(id);
      const { [id]: rules } = ANCHOR_RULES;
      const rule = rules.find((candidate) => candidate.name.includes("inverted T wave"));

      expect(rule?.name).toContain("J + 198 ms");
      expect(rule?.check(context).ok).toBe(true);
      for (const lead of leads) {
        expect(leadValue(context.reading, lead).tAtTpMm, lead).toBeLessThanOrEqual(-1);
      }
    },
  );
});
