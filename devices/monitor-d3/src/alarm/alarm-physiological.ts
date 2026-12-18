import { LETHAL_ONSET_MS } from "./alarm-catalogue.js";
import { categoryKeyOf } from "./alarm-settings.js";
import { rhythmClassOf } from "./rhythm-class.js";

import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings } from "./alarm-settings.js";

/**
 * The derived lethal arrhythmia alarms (D3-ALM-050 to D3-ALM-059): always on and always high
 * (D3-ALM-056); the source and the mode decide which of them exist (D3-ALM-057), the rhythm class
 * of the snapshot which of them holds (D3-ALM-058). The condition needs a valid ECG, so an invalid
 * ECG restarts every onset delay (D3-ALM-059, D3-ALM-080). While the pacer captures, the device
 * counts the paced complexes as beats (D3-PAC-042) and `Asystole` does not hold; it starts its onset
 * delay again when capture is lost (OQ-2483).
 *
 * @param facts - The alarm facts.
 * @returns The readings of `Asystole`, `V-Fib/V-Tach`, `V-Tach`, `Vent. Brady`, `Extreme Tachy` and `Extreme Brady`.
 */
export function derivedReadings(facts: AlarmFacts): readonly AlarmReading[] {
  const cls = facts.ecgValid ? rhythmClassOf(facts) : "none";
  const cable = !facts.padsSource;
  const extremeAllowed = cable && facts.mode !== "pacer";
  const { hr, thresholds } = facts;
  const derived = (
    id: AlarmReading["id"],
    condition: boolean,
    enabled: boolean,
    onsetDelayMs: number,
  ): AlarmReading => ({ id, condition, enabled, level: "high", onsetDelayMs });
  return [
    derived(
      "asystole",
      cls === "asystole" && !facts.pacingCaptured,
      true,
      thresholds.asystoleDelayS * 1000,
    ),
    derived("vFibVTach", cls === "vFibVTach", true, LETHAL_ONSET_MS),
    derived("vTach", cls === "vTach", cable, LETHAL_ONSET_MS),
    derived("ventBrady", cls === "ventBrady", extremeAllowed, LETHAL_ONSET_MS),
    derived(
      "extremeTachy",
      facts.ecgValid && hr !== undefined && hr > thresholds.extremeTachyBpm,
      extremeAllowed,
      0,
    ),
    derived(
      "extremeBrady",
      facts.ecgValid && hr !== undefined && hr < thresholds.extremeBradyBpm,
      extremeAllowed,
      0,
    ),
  ];
}

/**
 * `SpO2 Desat`, `CO2 Apnea` and `No Pulse` (D3-ALM-040 to D3-ALM-043): fixed levels, evaluated
 * while the row `SpO2` (or `awRR` for the apnea) is on and the mode displays the parameter.
 *
 * @param facts - The alarm facts.
 * @param settings - The alarm settings in force.
 * @returns The three readings.
 */
export function otherPhysiologicalReadings(
  facts: AlarmFacts,
  settings: AlarmSettings,
): readonly AlarmReading[] {
  const spo2On = settings.rows.spo2.enabled && facts.blocks.spo2;
  const desat = settings.spo2Desat[categoryKeyOf(facts.category)];
  return [
    {
      id: "spo2Desat",
      condition: facts.spo2 !== undefined && facts.spo2 < desat,
      enabled: spo2On,
      level: "high",
      onsetDelayMs: 0,
    },
    {
      id: "co2Apnea",
      condition: facts.apnea,
      enabled: settings.rows.awrr.enabled && facts.blocks.co2,
      level: "high",
      onsetDelayMs: 0,
    },
    { id: "noPulse", condition: facts.noPulse, enabled: spo2On, level: "low", onsetDelayMs: 0 },
  ];
}
