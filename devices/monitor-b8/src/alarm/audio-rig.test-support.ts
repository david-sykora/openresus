import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm, MonitorB8SetupProfile } from "@openresus/protocol";

import { ASYSTOLE, SINUS_60, monitoredPatient } from "../monitoring/patient.test-support.js";
import { alarmProfile, runBeats, setMonitored, startAlarmRig } from "./alarm-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

/** A rhythm of a generator at a rate. */
function rhythmOf(generatorId: string, rateBpm: number): PatientRhythm {
  return PatientRhythmSchema.parse({
    ...SINUS_60,
    id: generatorId,
    generator: { id: generatorId, params: {} },
    rateBpm,
  });
}

/** Asystole (B8-ALM-035). */
export const ASYSTOLE_RHYTHM: PatientRhythm = ASYSTOLE;

/** Ventricular tachycardia at 180 per minute: the derived alarm `V Tach` (B8-ALM-037). */
export const VTACH_RHYTHM = rhythmOf("ventricular", 180);

/** A device with the factory alarm settings and `Tachy` (medium) active since 30 s: HR 150 from 30 s of valid ECG. */
export function tachyRig(setup: MonitorB8SetupProfile = alarmProfile()): MachineRig {
  const rig = startAlarmRig(monitoredPatient(), setup);
  runBeats(rig, 75, 150);
  return rig;
}

/** `Asystole` (high, 5 s after the rhythm is seen) on a rig that has run 30 s at HR 80, so the HR alarms are armed. */
export function asystoleRig(setup: MonitorB8SetupProfile = alarmProfile()): MachineRig {
  const rig = startAlarmRig(monitoredPatient(), setup);
  runBeats(rig, 40, 80);
  setMonitored(rig, { rhythm: ASYSTOLE });
  rig.advance(5000);
  return rig;
}

/** The sinus rhythm of 60 per minute again. */
export function sinusAgain(rig: MachineRig): void {
  setMonitored(rig, { rhythm: SINUS_60 });
}

/** The profile of the alarms with the HR alarms off, for tests that let time pass without beats. */
export const NO_HR_ALARMS = { hr: { enabled: false, high: 150, low: 50 } } as const;

/** A device with `T1 high` (medium) active since 1 s: no beat is needed, the HR alarms are off. */
export function temperatureRig(alarms: Partial<MonitorB8SetupProfile["alarms"]> = {}): MachineRig {
  const rig = startAlarmRig(
    monitoredPatient({ vitals: { temperatureC: 41 } }),
    alarmProfile({ ...NO_HR_ALARMS, ...alarms }),
  );
  rig.advance(1000);
  return rig;
}
