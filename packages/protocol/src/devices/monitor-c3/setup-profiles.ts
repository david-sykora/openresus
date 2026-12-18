import { factoryProfile } from "./setup-profile.js";

import type { SetupProfile } from "./setup-profile.js";

/**
 * The values the training profiles share (C3-SET-155, OQ-850): an instant start, the charging tone
 * in both modes, the spoken prompts, the metronome starting in `Adult 30:2` in AED and in manual
 * mode, the QRS/pulse tone available at volume 4, tone volumes 10, the short NIBP measurement, the
 * batteries charged and mains on. The factory profile already has the prompts, the QRS/pulse tone,
 * the volumes and the batteries; they are named here so the profiles hold them whatever the
 * factory profile becomes.
 */
const TRAINING_BASE: SetupProfile = {
  ...factoryProfile,
  defib: { ...factoryProfile.defib, chargingToneAed: true, chargingToneManual: true },
  voice: { aedPrompts: true, volume: 10 },
  metronome: {
    ...factoryProfile.metronome,
    autostartAed: "adult30to2",
    autostartManual: "adult30to2",
    compressionToneVolume: 10,
    ventilationToneVolume: 10,
  },
  qrsPulseTone: { ...factoryProfile.qrsPulseTone, enabled: true, volume: 4 },
  simulation: {
    ...factoryProfile.simulation,
    battery1: { kind: "charged", chargePercent: 100 },
    battery2: { kind: "charged", chargePercent: 100 },
    battery3: { kind: "charged", chargePercent: 100 },
    mains: true,
    nibpDurationProfile: "demo",
    startMode: "instant",
  },
  telemetry: {
    // Sample data: the names are setup values, not texts to translate, so they stay the same in
    // every language.
    destinations: [
      { name: "Cardiac centre", kind: "server" },
      { name: "Dispatch", kind: "fax" },
    ],
    defaultDestination: "Cardiac centre",
  },
};

/**
 * The `aed-training` profile (C3-SET-151): the training values and the manual-mode code
 * required (`0000`), so trainees work in AED mode and need the code for manual mode.
 */
export const aedTrainingProfile: SetupProfile = {
  ...TRAINING_BASE,
  access: { ...TRAINING_BASE.access, manualDefibCodeRequired: true },
};

/**
 * The `als-training` profile (C3-SET-152): the training values, the automatic NIBP
 * interval enabled and the QRS/pulse tone at step 4 from the switch-on (C3-SET-159);
 * manual mode needs no code.
 */
export const alsTrainingProfile: SetupProfile = {
  ...TRAINING_BASE,
  nibp: { ...TRAINING_BASE.nibp, autoEnabled: true },
  simulation: { ...TRAINING_BASE.simulation, qrsToneAtSwitchOn: "4" },
};

/**
 * The built-in setup profiles of MonitorC3 by ID (`factory`, `aed-training`, `als-training`), in
 * the order they are listed. The IDs are kebab-case and per model (C3-SET-004).
 */
export const monitorC3SetupProfiles: Readonly<Record<string, SetupProfile>> = {
  factory: factoryProfile,
  "aed-training": aedTrainingProfile,
  "als-training": alsTrainingProfile,
};
