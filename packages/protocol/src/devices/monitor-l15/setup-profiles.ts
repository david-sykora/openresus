import { factoryProfile } from "./setup-profile.js";

import type { SetupProfile } from "./setup-profile.js";

/**
 * The receiving stations of the training profiles (03-power-and-setup, "Additional built-in
 * profiles"): the default site is the first one. The names are sample data, setup values and not
 * texts to translate, so they are the same in every language of the device.
 */
const TRAINING_SITES: SetupProfile["transmission"] = {
  ...factoryProfile.transmission,
  sites: ["Cardiac centre", "Dispatch"],
  defaultSite: "Cardiac centre",
};

/**
 * The values the training profiles share: an instant start (L15-SET-211), batteries 100 %,
 * the shock tone, the voice prompts and the metronome on with the adult 30:2 ratio, alarm volume 5
 * and the two receiving stations. The factory profile already has the shock tone, the voice
 * prompts, the metronome, the volume and the batteries; they are named here so the profiles hold
 * them whatever the factory profile becomes.
 */
const TRAINING_BASE: SetupProfile = {
  ...factoryProfile,
  manual: { ...factoryProfile.manual, shockTone: true, voicePrompts: true },
  metronome: { ...factoryProfile.metronome, metronome: true, adultNoAirwayRatio: "30:2" },
  alarms: { ...factoryProfile.alarms, alarmVolume: 5 },
  transmission: TRAINING_SITES,
  simulation: {
    ...factoryProfile.simulation,
    battery1: { kind: "charged", chargePercent: 100 },
    battery2: { kind: "charged", chargePercent: 100 },
    startMode: "instant",
  },
};

/**
 * The `aed-training` profile (L15-SET-200): the training values, manual access
 * `aedConfirmOnce` and channel 1 default `paddles`, so the device starts in AED mode, and the
 * SpO2 pulse tone off.
 */
export const aedTrainingProfile: SetupProfile = {
  ...TRAINING_BASE,
  manual: { ...TRAINING_BASE.manual, manualAccess: "aedConfirmOnce" },
  monitoring: { ...TRAINING_BASE.monitoring, channel1Default: "paddles", spo2Tone: false },
};

/**
 * The `aed-passcode` profile (OQ-318): the `aed-training` profile with manual access
 * `aedPasscodeAlways`, so that every request for the Manual mode asks for the passcode
 * (L15-AED-063). It exists to reach the passcode entry through the device page.
 */
export const aedPasscodeProfile: SetupProfile = {
  ...aedTrainingProfile,
  manual: { ...aedTrainingProfile.manual, manualAccess: "aedPasscodeAlways" },
};

/** The QRS volume `als-training` starts with (L15-SET-212): the SpO2 tone starts at the same step. */
export const ALS_TRAINING_QRS_VOLUME = 5;

/**
 * The `als-training` profile (L15-SET-201): the training values, manual access
 * `manualDirect`, channel 2 on SpO2, channel 3 on CO2 and alarms on at power on, so trainees see
 * all three waveforms, the SpO2 pulse tone on and the QRS beep at volume 5 from the power-on
 * (L15-SET-212).
 */
export const alsTrainingProfile: SetupProfile = {
  ...TRAINING_BASE,
  manual: { ...TRAINING_BASE.manual, manualAccess: "manualDirect" },
  monitoring: {
    ...TRAINING_BASE.monitoring,
    channel2: "spo2",
    channel3: "co2",
    spo2Tone: true,
  },
  alarms: { ...TRAINING_BASE.alarms, alarmsAtPowerOn: true },
  simulation: { ...TRAINING_BASE.simulation, qrsVolumeAtPowerOn: ALS_TRAINING_QRS_VOLUME },
};

/**
 * The built-in setup profiles by ID (`factory`, `aed-training`, `aed-passcode`,
 * `als-training`), in the order they are listed. The IDs are kebab-case, like
 * every setup profile ID.
 */
export const monitorL15SetupProfiles: Readonly<Record<string, SetupProfile>> = {
  factory: factoryProfile,
  "aed-training": aedTrainingProfile,
  "aed-passcode": aedPasscodeProfile,
  "als-training": alsTrainingProfile,
};
