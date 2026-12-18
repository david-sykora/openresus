import type { AlarmFacts } from "./alarm-facts.js";

/** The derived rhythm alarm a rhythm gives (D3-ALM-050 to D3-ALM-053), or none. */
export type RhythmClass = "asystole" | "vFibVTach" | "vTach" | "ventBrady" | "none";

/**
 * The rhythm class of the snapshot rhythm (D3-ALM-050 to D3-ALM-053, D3-ALM-057, D3-ALM-058): only
 * the generator and the rate are read, never the physiology catalogue, the shock advisory, the
 * noise or the motion flag. `asystole` is asystole; `fibrillation` and `polymorphic-vt` are
 * `V-Fib/V-Tach`; `ventricular` above `ecg.vtachRateBpm` is `V-Fib/V-Tach` with the source `Pads`
 * and `V-Tach` with a cable lead, below `ecg.vbrdRateBpm` it is `Vent. Brady` with a cable lead
 * outside Pacer mode; every other generator is none.
 *
 * @param facts - The alarm facts.
 * @returns The class.
 */
export function rhythmClassOf(facts: AlarmFacts): RhythmClass {
  const { rhythm, thresholds, padsSource, mode } = facts;
  if (rhythm === undefined) {
    return "none";
  }
  switch (rhythm.generatorId) {
    case "asystole":
      return "asystole";
    case "fibrillation":
    case "polymorphic-vt":
      return "vFibVTach";
    case "ventricular":
      return ventricularClass(rhythm.rateBpm, thresholds, padsSource, mode === "pacer");
    default:
      return "none";
  }
}

function ventricularClass(
  rate: number | null,
  thresholds: AlarmFacts["thresholds"],
  padsSource: boolean,
  pacer: boolean,
): RhythmClass {
  if (rate === null) {
    return "none";
  }
  if (rate > thresholds.vtachRateBpm) {
    return padsSource ? "vFibVTach" : "vTach";
  }
  return rate < thresholds.vbrdRateBpm && !padsSource && !pacer ? "ventBrady" : "none";
}
