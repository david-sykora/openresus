import {
  NO_ECG_PATHOLOGY,
  PatientRhythmSchema,
  PatientSnapshotSchema,
  monitorC3FactoryProfile,
} from "@openresus/protocol";
import type {
  Attachments,
  Flags,
  MonitorC3Mode,
  MonitorC3SetupProfile,
  PatientRhythm,
  PatientSnapshot,
  Vitals,
} from "@openresus/protocol";

import { channelDisplayFrom } from "../machine/index.js";
import { freshMonitoring } from "./channel-state.js";

import type { Ecg12Phase } from "../ecg12/index.js";
import type { ChannelDisplay } from "../machine/index.js";
import type { ChannelSettings, MenuView, NibpMenuView } from "../menus/area-hooks.js";
import type { MetronomeMenuView } from "../metronome/metronome-menu.js";
import type { PacerMenuView } from "../pacer/pacer-model.js";
import type { SyncMenuView } from "../sync/sync-menu.js";
import type { TherapyMenuView } from "../therapy/manual-instruction.js";

/** What a test can change in the monitored patient. */
export interface PatientOverrides {
  readonly vitals?: Partial<Vitals>;
  readonly attachments?: Partial<Attachments>;
  readonly flags?: Partial<Flags>;
  readonly rhythm?: PatientRhythm;
  readonly sessionTimeMs?: number;
}

/** Sinus rhythm at 60 per minute, one QRS every second from 12 s (the rhythm of the HR tests). */
export const SINUS_60: PatientRhythm = PatientRhythmSchema.parse({
  id: "sinus",
  category: "perfusing",
  generator: {
    id: "sinus",
    params: { prMs: 160, qrsMs: 90, rateVariability: 0, morphology: "normal" },
  },
  rateBpm: 60,
  amplitudeMv: 1,
  seed: 1_234_567_890,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 60, qrsMs: 90, pulseless: false },
});

/** The rhythm of the patient with a new start time (a rhythm change of the server). */
export function rhythmStartingAt(rhythm: PatientRhythm, startedAtMs: number): PatientRhythm {
  return PatientRhythmSchema.parse({ ...rhythm, startedAtMs });
}

/** A rhythm the waveform engine refuses: the generator takes no parameter `unknown`. */
export const REFUSED_RHYTHM: PatientRhythm = PatientRhythmSchema.parse({
  ...SINUS_60,
  generator: { id: "sinus", params: { unknown: 1 } },
});

/** Asystole: no beats, a wandering baseline. */
export const ASYSTOLE: PatientRhythm = PatientRhythmSchema.parse({
  id: "asystole",
  category: "nonPerfusing",
  generator: { id: "asystole", params: {} },
  rateBpm: null,
  amplitudeMv: 0,
  seed: 1_234_567_891,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 0, rateBpm: 0, qrsMs: 0, pulseless: true },
});

/** Ventricular fibrillation of 0.5 mV: coarse, so the shock advisory analysis advises a shock (L15-AED-040). */
export const VENTRICULAR_FIBRILLATION: PatientRhythm = PatientRhythmSchema.parse({
  id: "vf",
  category: "nonPerfusing",
  generator: { id: "fibrillation", params: {} },
  rateBpm: 300,
  amplitudeMv: 0.5,
  seed: 1_234_567_892,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 0.5, rateBpm: 300, qrsMs: 0, pulseless: true },
});

/** Fine ventricular fibrillation of 0.15 mV: an intermediate rhythm, which the default scenario setting does not shock (L15-AED-043). */
export const FINE_FIBRILLATION: PatientRhythm = PatientRhythmSchema.parse({
  ...VENTRICULAR_FIBRILLATION,
  id: "vf-fine",
  amplitudeMv: 0.15,
  shockAdvisory: { peakToPeakMv: 0.15, rateBpm: 300, qrsMs: 0, pulseless: true },
});

/**
 * A monitored adult: nothing attached, sinus rhythm, a pulse, normal vitals. A test attaches what
 * it needs (pads, cable, probe, line).
 *
 * @param overrides - Fields to change.
 * @returns A valid patient snapshot.
 */
export function patientWith(overrides: PatientOverrides = {}): PatientSnapshot {
  return PatientSnapshotSchema.parse({
    seq: 1,
    sessionTimeMs: overrides.sessionTimeMs ?? 0,
    rhythm: overrides.rhythm ?? SINUS_60,
    vitals: {
      hr: 60,
      spo2: 97,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 12,
      temperatureC: 36.8,
      perfusionIndex: 4,
      cohb: 1,
      methb: 0.5,
      ...overrides.vitals,
    },
    attachments: {
      pads: false,
      spo2Probe: false,
      nibpCuff: false,
      co2Line: false,
      tempProbe: false,
      ecgLeads: { set: "none", off: [] },
      ...overrides.attachments,
    },
    flags: {
      cprInProgress: false,
      cprQuality: 0,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
      pulsePresent: true,
      pacingCaptured: false,
      ...overrides.flags,
    },
    pacingResponse: {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
    ecgPathology: NO_ECG_PATHOLOGY,
    respiration: { seed: 987_654_321, startedAtMs: 0 },
  });
}

/** The patient with the 4-pole cable, the probe and the CO2 line on: every sensor attached. */
export function monitoredPatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return patientWith({
    ...overrides,
    attachments: {
      spo2Probe: true,
      co2Line: true,
      ecgLeads: { set: "limb5", off: [] },
      ...overrides.attachments,
    },
  });
}

/** The therapy part of a view outside manual mode: nothing to show. */
const NO_THERAPY_VIEW: TherapyMenuView = {
  phase: undefined,
  instruction: "select",
  jogSymbol: false,
  jogOnEnergy: false,
  cableConnected: true,
  aed: undefined,
};

/** The pacer part of a view while the pacer is off and its panel is not shown. */
const NO_PACER_VIEW: PacerMenuView = {
  panel: "hidden",
  therapy: "inactive",
  promptForm: undefined,
  prompt: undefined,
  mode: "demand",
  intensityMa: 0,
  frequency: 70,
  note: false,
  cableConnected: true,
  overdriveAllowed: false,
};

/**
 * The view of the menus the areas see, with the channels at a fresh switch-on.
 *
 * @param mode - The device mode.
 * @param patch - Settings of the channels to change.
 * @param setup - The setup profile.
 * @param nibp - Settings of the NIBP to change.
 * @param therapy - Settings of manual mode to change.
 * @param metronome - Settings of the CPR metronome to change.
 * @param sync - Settings of the sync menu to change; the mission starts with Auto Sync.
 * @param pacer - Settings of the pacer panel to change; the pacer is off with its panel hidden.
 * @param ecg12 - The state of the diagnostic ECG; closed when omitted.
 * @returns The view.
 */
export function viewOf(
  mode: MonitorC3Mode = "monitoring",
  patch: Partial<ChannelSettings> = {},
  setup: MonitorC3SetupProfile = monitorC3FactoryProfile,
  nibp: Partial<NibpMenuView> = {},
  therapy: Partial<TherapyMenuView> = {},
  metronome: Partial<MetronomeMenuView> = {},
  sync: Partial<SyncMenuView> = {},
  pacer: Partial<PacerMenuView> = {},
  ecg12: Ecg12Phase = "closed",
): MenuView {
  const fresh = freshMonitoring(setup);
  return {
    mode,
    setup,
    channels: {
      display: fresh.display,
      leads: fresh.ecg.leads,
      leadSet: "limb5",
      qrsVolume: "off",
      co2Phase: "noSensor",
      ...patch,
    },
    nibp: { ui: "closed", meas: "idle", interval: "off", ...nibp },
    therapy: { ...NO_THERAPY_VIEW, ...therapy },
    metronome: { mode: undefined, volume: 10, running: false, ...metronome },
    sync: { mode: "autoSync", ...sync },
    pacer: { ...NO_PACER_VIEW, ...pacer },
    ecg12,
  };
}

/**
 * What the screen draws of the channels at a fresh switch-on of a mode.
 *
 * @param mode - The device mode.
 * @param setup - The setup profile.
 * @returns The channels of a mission that has just started.
 */
export function freshChannels(
  mode: MonitorC3Mode = "monitoring",
  setup: MonitorC3SetupProfile = monitorC3FactoryProfile,
): ChannelDisplay {
  return channelDisplayFrom({ monitoring: freshMonitoring(setup), mode });
}
