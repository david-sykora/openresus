import { leadValue } from "../measure/beat-fixtures.test-support.js";
import { stemiPairs } from "../measure/criteria.test-support.js";
import { READING_LEADS, valuesOf } from "./preset-readings.test-support.js";
import {
  atLeastMm,
  atMostMm,
  chestInvertedAtTp,
  everyLead,
  leadOf,
  mm,
  namesOf,
  outcome,
  rule,
  tpDepthOf,
} from "./rule.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { Rule } from "./rule.test-support.js";

/**
 * The building blocks of the anchor rules of `docs/architecture/twelve-lead.md` section 5.4.
 * ST values are the change the pathology adds (section 4); only the rules that name
 * the STEMI criteria use the total signal. A bound on an ST change is read with the ST tolerance of
 * the preset data; "elevated" is at least 0.5 mm and "depressed" at most -0.5 mm.
 */

/** Smallest ST change that counts as an elevation or a depression, in millimetres. */
export const VISIBLE_MM = 0.5;

/** Depth below which a reciprocal depression is mild, in millimetres. */
const MILD_LIMIT_MM = 1.5;

/** Smallest positive part of a biphasic T wave in millimetres (a deflection of 0.1 mm). */
const BIPHASIC_POSITIVE_MM = 0.1;

/** Smallest T / QRS peak-to-peak ratio of a hyperacute T wave (section 5.4). */
const HYPERACUTE_T_RATIO = 0.36;

/** Share of the normal R wave that counts as "R preserved". */
const R_PRESERVED_SHARE = 0.95;

/** Largest ST change of a pattern "without ST change" and of one with an ST change of at most 0.5 mm, in millimetres. */
const NO_CHANGE_MM = 0.05;

/** Largest total ST at J of a pattern "without ST change" in millimetres. */
const NO_CHANGE_TOTAL_MM = 1;

/** ST elevation of at least some millimetres in each lead of a list. */
export function elevated(leads: readonly EcgLead[], minMm = VISIBLE_MM): Rule {
  return rule(`ST elevation of at least ${mm(minMm)} mm in ${leads.join(" ")}`, ({ change }) =>
    everyLead(leads, change, (value) => atLeastMm(value, minMm), `ST change >= ${mm(minMm)}`),
  );
}

/** ST depression of at least some millimetres in each lead of a list. */
export function depressed(leads: readonly EcgLead[], minMm = VISIBLE_MM): Rule {
  return rule(`ST depression of at least ${mm(minMm)} mm in ${leads.join(" ")}`, ({ change }) =>
    everyLead(leads, change, (value) => atMostMm(value, -minMm), `ST change <= ${mm(-minMm)}`),
  );
}

/** No ST elevation in the leads of a list. */
export function notElevated(leads: readonly EcgLead[]): Rule {
  return rule(`no ST elevation in ${leads.join(" ")}`, ({ change }) =>
    everyLead(leads, change, (value) => value < VISIBLE_MM, `ST change < ${mm(VISIBLE_MM)}`),
  );
}

/** No ST depression in the leads of a list. */
export function notDepressed(leads: readonly EcgLead[]): Rule {
  return rule(`no ST depression in ${leads.join(" ")}`, ({ change }) =>
    everyLead(leads, change, (value) => value > -VISIBLE_MM, `ST change > ${mm(-VISIBLE_MM)}`),
  );
}

/** The highest ST elevation of all leads is in one of the leads of a list. */
export function maximumIn(leads: readonly EcgLead[]): Rule {
  return rule(`maximum ST elevation in ${leads.join(" or ")}`, ({ change }) => {
    const highest = Math.max(...leads.map((lead) => leadOf(change, lead)));
    const overall = Math.max(...Object.values(change));
    return outcome(
      highest >= overall,
      `highest of ${leads.join(" ")} ${mm(highest)}, of all leads ${mm(overall)}`,
    );
  });
}

/** The depression in one lead is deeper than in another. */
export function deeperThan(lead: EcgLead, other: EcgLead): Rule {
  return rule(`ST depression in ${lead} deeper than in ${other}`, ({ change }) => {
    const first = leadOf(change, lead);
    const second = leadOf(change, other);
    return outcome(
      first < second && atMostMm(first, -VISIBLE_MM),
      `${lead} ${mm(first)}, ${other} ${mm(second)}`,
    );
  });
}

/** A mild depression (0.5 to 1.5 mm) in a lead. */
export function mildDepression(lead: EcgLead): Rule {
  return rule(`mild reciprocal ST depression in ${lead}`, ({ change }) => {
    const value = leadOf(change, lead);
    return outcome(atMostMm(value, -VISIBLE_MM) && value > -MILD_LIMIT_MM, `${lead} ${mm(value)}`);
  });
}

/** The deepest ST depression of all leads is in a given lead. */
export function deepestIn(lead: EcgLead): Rule {
  return rule(`maximal ST depression in ${lead}`, ({ change }) => {
    const deepest = READING_LEADS.reduce((best, other) =>
      leadOf(change, other) < leadOf(change, best) ? other : best,
    );
    return outcome(deepest === lead, `deepest lead ${deepest} ${mm(leadOf(change, deepest))}`);
  });
}

/** The elevation in one lead is higher than (or as high as) in another. */
export function higherThan(lead: EcgLead, other: EcgLead, orEqual: boolean): Rule {
  return rule(`ST elevation in ${lead} ${orEqual ? ">=" : ">"} ${other}`, ({ change }) => {
    const first = leadOf(change, lead);
    const second = leadOf(change, other);
    return outcome(
      orEqual ? first >= second : first > second,
      `${lead} ${mm(first)}, ${other} ${mm(second)}`,
    );
  });
}

/** A condition on the ratio of the V3 depression to the III elevation. */
export function v3OverIii(name: string, holds: (ratio: number) => boolean): Rule {
  return rule(`ratio of the V3 depression to the III elevation ${name}`, ({ change }) => {
    const ratio = -leadOf(change, "V3") / leadOf(change, "III");
    return outcome(holds(ratio), `ratio ${ratio.toFixed(3)}`);
  });
}

/** No pair of contiguous leads meets the STEMI criteria in the total signal. */
export function noStemi(): Rule {
  return rule("no lead pair meets the STEMI criteria (total ST)", ({ reading }) => {
    const pairs = stemiPairs(valuesOf(reading, (lead) => lead.stJMm));
    return outcome(pairs.length === 0, `${String(pairs.length)} pairs`);
  });
}

/** No lead has a pathological Q wave. */
export function noPathologicalQ(): Rule {
  return rule("no pathological Q wave in any lead", ({ reading }) => {
    const found = READING_LEADS.filter((lead) => leadValue(reading, lead).pathologicalQ);
    return outcome(found.length === 0, `leads with a pathological Q: ${namesOf(found)}`);
  });
}

/** An upright T wave in the leads of a list. */
export function uprightT(leads: readonly EcgLead[]): Rule {
  return rule(`upright T wave in ${leads.join(" ")}`, ({ reading }) =>
    everyLead(
      leads,
      valuesOf(reading, (lead) => lead.tPeakMm),
      (value) => value > 0,
      "T peak > 0",
    ),
  );
}

/**
 * An inverted T wave in the leads of a list, read at J + 198 ms, the T-peak time of the normal
 * template: the signal minus the baseline there is at most -1 mm (limb leads
 * included, so that a two-phase wave cannot hide behind its extreme).
 */
export function invertedT(leads: readonly EcgLead[]): Rule {
  return rule(
    `inverted T wave (signal at J + 198 ms <= -1 mm) in ${leads.join(" ")}`,
    ({ reading }) => {
      const atTp = everyLead(
        leads,
        valuesOf(reading, (lead) => lead.tAtTpMm),
        (value) => value <= -1,
        "T at J + 198 ms <= -1",
      );
      const upright = leads.filter((lead) => leadValue(reading, lead).tAtTpMm > -1);
      return outcome(
        atTp.ok,
        `${atTp.detail}; leads not inverted at the T peak time: ${namesOf(upright)}`,
      );
    },
  );
}

/** Every limb lead changes by less than a bound. */
export function limbBelow(limitMm: number): Rule {
  return rule(`limb leads below ${mm(limitMm)} mm`, ({ change }) =>
    everyLead(
      ["I", "II", "III", "aVR", "aVL", "aVF"],
      change,
      (value) => Math.abs(value) < limitMm,
      `|ST change| < ${mm(limitMm)}`,
    ),
  );
}

/** aVR elevated by an amount in a range. */
export function aVrBetween(lowMm: number, highMm: number): Rule {
  return rule(`aVR elevated ${mm(lowMm)} to ${mm(highMm)} mm`, ({ change }) => {
    const value = leadOf(change, "aVR");
    return outcome(atLeastMm(value, lowMm) && atMostMm(value, highMm), `aVR ${mm(value)}`);
  });
}

/** The T wave is at least a share of the QRS peak to peak in one of the leads of a list. */
export function tOverQrs(leads: readonly EcgLead[]): Rule {
  return rule(
    `T / QRS peak-to-peak at least ${mm(HYPERACUTE_T_RATIO)} in one of ${leads.join(" ")}`,
    ({ reading }) => {
      const ratios = leads.map((lead) => {
        const { tPeakMm, qrsMm } = leadValue(reading, lead);
        return { lead, ratio: tPeakMm / qrsMm };
      });
      return outcome(
        ratios.some(({ ratio }) => ratio >= HYPERACUTE_T_RATIO),
        ratios.map(({ lead, ratio }) => `${lead} ${ratio.toFixed(2)}`).join(", "),
      );
    },
  );
}

/** Every lead changes by at most a bound. */
export function changeAtMost(limitMm: number): Rule {
  return rule(`ST change of at most ${mm(limitMm)} mm in every lead`, ({ change }) =>
    everyLead(
      READING_LEADS,
      change,
      (value) => atMostMm(Math.abs(value), limitMm),
      `|ST change| <= ${mm(limitMm)}`,
    ),
  );
}

/** No ST change and a total ST below 1 mm in every lead. */
export function noStChange(): Rule {
  return rule("no ST change and a total ST below 1 mm", ({ change, reading }) => {
    const unchanged = everyLead(
      READING_LEADS,
      change,
      (value) => Math.abs(value) <= NO_CHANGE_MM,
      `|ST change| <= ${mm(NO_CHANGE_MM)}`,
    );
    const total = everyLead(
      READING_LEADS,
      valuesOf(reading, (lead) => lead.stJMm),
      (value) => Math.abs(value) < NO_CHANGE_TOTAL_MM,
      `|total ST| < ${mm(NO_CHANGE_TOTAL_MM)}`,
    );
    return outcome(unchanged.ok && total.ok, `${unchanged.detail}; ${total.detail}`);
  });
}

/** R is preserved in every lead. */
export function rPreserved(): Rule {
  return rule("R preserved in every lead", ({ reading, normal }) => {
    const lost = READING_LEADS.filter(
      (lead) => leadValue(reading, lead).rMm < R_PRESERVED_SHARE * leadValue(normal, lead).rMm,
    );
    return outcome(lost.length === 0, `leads that lose R: ${namesOf(lost)}`);
  });
}

/** A biphasic T wave with a terminal negative part in the leads of a list. */
export function biphasicTerminalNegative(leads: readonly EcgLead[], negativeMm: number): Rule {
  return rule(
    `biphasic T wave with a terminal negative part of at most ${mm(negativeMm)} mm in ${leads.join(" ")}`,
    ({ reading }) => {
      const failing = leads.filter((lead) => {
        const { tPositiveMm, tNegativeMm, positiveFirst } = leadValue(reading, lead);
        return !(tPositiveMm >= BIPHASIC_POSITIVE_MM && tNegativeMm <= negativeMm && positiveFirst);
      });
      const parts = leads.map((lead) => {
        const { tPositiveMm, tNegativeMm } = leadValue(reading, lead);
        return `${lead} +${mm(tPositiveMm)} / ${mm(tNegativeMm)}`;
      });
      return outcome(failing.length === 0, parts.join(", "));
    },
  );
}

/** A deep T inversion (peak at most some millimetres) in the leads of a list. */
export function deepInversion(leads: readonly EcgLead[], peakMm: number): Rule {
  return rule(
    `deep symmetric T inversion (peak <= ${mm(peakMm)} mm) in ${leads.join(" ")}`,
    ({ reading }) => {
      const peaks = everyLead(
        leads,
        valuesOf(reading, (lead) => lead.tPeakMm),
        (value) => value <= peakMm,
        `T peak <= ${mm(peakMm)}`,
      );
      const shallow = leads.filter(
        (lead) => !chestInvertedAtTp(lead, leadValue(reading, lead).tAtTpMm, tpDepthOf(peakMm)),
      );
      return outcome(
        peaks.ok && shallow.length === 0,
        `${peaks.detail}; chest leads not inverted at the T peak time: ${namesOf(shallow)}`,
      );
    },
  );
}

/** A horizontal or downsloping depression: the change at J and ST80 not above it. */
export function flatOrDownsloping(leads: readonly EcgLead[]): Rule {
  return rule(
    `horizontal or downsloping depression of at least ${mm(VISIBLE_MM)} mm in ${leads.join(" ")}`,
    ({ change, reading, normal }) => {
      const depression = everyLead(
        leads,
        change,
        (value) => atMostMm(value, -VISIBLE_MM),
        `ST change <= ${mm(-VISIBLE_MM)}`,
      );
      const flat = leads.every(
        (lead) =>
          leadValue(reading, lead).st80Mm - leadValue(normal, lead).st80Mm <=
          leadOf(change, lead) + 1e-6,
      );
      return outcome(
        depression.ok && flat,
        `${depression.detail}; ST80 not above ST at J: ${String(flat)}`,
      );
    },
  );
}

/** A depression of at least 1 mm in at least six leads. */
export function depressionInSixLeads(): Rule {
  return rule("depression of at least 1 mm in at least 6 leads", ({ change }) => {
    const deep = READING_LEADS.filter((lead) => atMostMm(leadOf(change, lead), -1));
    return outcome(deep.length >= 6, `${String(deep.length)} leads: ${deep.join(" ")}`);
  });
}

/** aVR elevated by at least 1 mm and at least as much as V1. */
export function aVrOverV1(): Rule {
  return rule("aVR elevated at least 1 mm and at least as much as V1", ({ change }) => {
    const avr = leadOf(change, "aVR");
    const v1 = leadOf(change, "V1");
    return outcome(atLeastMm(avr, 1) && avr >= v1, `aVR ${mm(avr)}, V1 ${mm(v1)}`);
  });
}

/** The upsloping J depression of 1 to 3 mm in V1 to V6 with ST80 above the ST at J. */
export function upslopingDepression(): Rule {
  const chest: readonly EcgLead[] = ["V1", "V2", "V3", "V4", "V5", "V6"];
  return rule("upsloping J depression of 1 to 3 mm in V1 to V6", ({ change, reading, normal }) => {
    const deep = everyLead(
      chest,
      change,
      (value) => atMostMm(value, -1) && atLeastMm(value, -3),
      "ST change -3 to -1",
    );
    const upsloping = chest.every(
      (lead) =>
        leadValue(reading, lead).st80Mm - leadValue(normal, lead).st80Mm > leadOf(change, lead),
    );
    return outcome(
      deep.ok && upsloping,
      `${deep.detail}; ST80 above ST at J in all: ${String(upsloping)}`,
    );
  });
}
