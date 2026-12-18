import type { PacerAlarmId } from "../pacer/pacer-alarm-facts.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings } from "./alarm-settings.js";

/** Whether a mode shows the ECG alarms of the technical kind: Monitor, Manual Defib and Pacer mode (D3-ALM-070, D3-ALM-074). */
function inEcgModes(facts: AlarmFacts): boolean {
  return facts.mode !== "aed";
}

/** Whether the pacer facts hold an alarm; the facts exist in Pacer mode only. */
export function pacerFactHolds(facts: AlarmFacts, id: PacerAlarmId): boolean {
  return facts.mode === "pacer" && facts.pacer.some((fact) => fact.id === id);
}

function technical(
  id: AlarmId,
  condition: boolean,
  enabled: boolean,
  level: AlarmReading["level"],
): AlarmReading {
  return { id, condition, enabled, level, onsetDelayMs: 0 };
}

/**
 * The technical alarms (D3-ALM-070 to D3-ALM-077, D3-ALM-089). The pacer `ECG Lead Off` replaces
 * the lead-off alarm in the same instance, high (D3-ALM-089); `Pads/Paddles Off` is never raised in
 * Pacer or AED mode (D3-ALM-071, D3-ALM-138); the S alarms are always on (D3-ALM-078).
 *
 * @param facts - The alarm facts.
 * @param settings - The alarm settings in force.
 * @returns The readings.
 */
export function technicalReadings(
  facts: AlarmFacts,
  settings: AlarmSettings,
): readonly AlarmReading[] {
  const pacerLead = pacerFactHolds(facts, "pacerEcgLeadOff");
  const padsModes = facts.mode === "monitor" || facts.mode === "manual";
  return [
    technical(
      "ecgLeadOff",
      pacerLead || (!facts.padsSource && facts.leadOff !== undefined),
      inEcgModes(facts),
      pacerLead ? "high" : settings.ecgLeadOffLevel,
    ),
    technical("padsPaddlesOff", facts.padsOff, padsModes, "low"),
    technical("spo2SensorOff", facts.sensorOff, facts.blocks.spo2, settings.spo2SensorOffLevel),
    technical("nibpFailure", facts.nibpCondition !== undefined, true, "low"),
    technical("ecgNoise", facts.ecgNoise, inEcgModes(facts) && facts.ecgValid, "low"),
    technical("noBattery", facts.noBattery, true, "low"),
    technical("lowBattery", facts.lowBattery, true, "high"),
    technical("batteryDepleted", facts.depleted, true, "high"),
    technical("padsCableOff", pacerFactHolds(facts, "padsCableOff"), true, "high"),
    technical("padsOff", pacerFactHolds(facts, "padsOff"), true, "high"),
    technical(
      "pacerStoppedAbnormally",
      pacerFactHolds(facts, "pacerStoppedAbnormally"),
      true,
      "high",
    ),
  ];
}
