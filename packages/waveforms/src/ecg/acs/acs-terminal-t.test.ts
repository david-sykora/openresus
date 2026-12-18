import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS, STEMI_PRESETS } from "@openresus/protocol";
import type { EcgPathologyPresetId } from "@openresus/protocol";

import { PRESET_IDS } from "./layer-fixtures.test-support.js";
import { contextOf } from "./preset-context.test-support.js";
import { limbTurnsOutcome, terminalDipOutcome } from "./terminal-t-rules.test-support.js";

/**
 * The terminal part of the T wave at the minimum, default and maximum ST value.
 * No limb lead of an NSTE preset has a two-phase T wave (from J + 80 ms to the T end the
 * signal turns at most once, hysteresis 0.3 mm). In V1 to V3, where the ST change of the
 * preset at J is negative, the total signal from J + 198 ms to the T end is never below -0.1 mm
 * (the acute stage of a STEMI preset, the natural state of the others).
 */

const NSTE_IDS: readonly EcgPathologyPresetId[] = [
  "nsteLateral",
  "nsteInferior",
  "diffuseSubendocardial",
];

/** The ST values of the range of a preset: minimum, default and maximum; none for a preset without an ST value. */
function stValuesOf(id: EcgPathologyPresetId): readonly (number | undefined)[] {
  const { [id]: info } = ECG_PATHOLOGY_PRESETS;
  return info.st === null ? [undefined] : [info.st.minMm, info.st.defaultMm, info.st.maxMm];
}

function contextAt(
  id: EcgPathologyPresetId,
  stMm: number | undefined,
): ReturnType<typeof contextOf> {
  return contextOf(id, stMm === undefined ? {} : { stMm });
}

describe("no two-phase limb T", () => {
  for (const id of NSTE_IDS) {
    for (const stMm of stValuesOf(id)) {
      it(`${id}: no limb lead has a two-phase T wave at ${String(stMm)} mm`, () => {
        const verdict = limbTurnsOutcome(contextAt(id, stMm));

        expect(verdict.ok, verdict.detail).toBe(true);
      });
    }
  }
});

describe("no terminal artefact in V1 to V3", () => {
  for (const id of PRESET_IDS) {
    for (const stMm of stValuesOf(id)) {
      it(`${id}: the total signal from J + 198 ms to the T end stays above -0.1 mm where the ST change is negative (ST ${String(stMm)} mm${STEMI_PRESETS.some((stemi) => stemi === id) ? ", acute" : ""})`, () => {
        const verdict = terminalDipOutcome(contextAt(id, stMm));

        expect(verdict.ok, verdict.detail).toBe(true);
      });
    }
  }
});
