import { createFakeClock, createSeededRng } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { GeneratorIdSchema, PresetIdSchema, RhythmIdSchema } from "@openresus/protocol";
import type { Attachments, PresetId, RhythmId } from "@openresus/protocol";

import { createPatientState } from "./patient-state.js";

import type { PatientCatalogue, PresetDefinition, RhythmDefinition } from "./catalogue.js";
import type { PatientContext } from "./context.js";
import type { PatientState, PatientStateInit } from "./patient-state.js";
import type { VitalValues } from "./vital-values.js";

/**
 * Test fixtures: a small catalogue and a monitored patient. The numbers are
 * test data (the vitals of the "Normal" and "ROSC" presets of the parity
 * document); they are not the content of the rhythm catalogue. Every function
 * returns fresh objects so tests never share mutable state. These helpers are
 * not exported from the package entry.
 */

/**
 * Freezes a value and everything inside it, so a test fails with a
 * `TypeError` when code under test changes its input.
 *
 * @param value - The value to freeze.
 * @returns The same value, frozen.
 */
export function deepFreeze<TValue>(value: TValue): TValue {
  if (typeof value === "object" && value !== null) {
    Object.freeze(value);
    const children: unknown[] = Object.values(value);
    for (const child of children) {
      deepFreeze(child);
    }
  }
  return value;
}

/** Id of a fixture rhythm. */
export function rhythmId(key: string): RhythmId {
  return RhythmIdSchema.parse(key);
}

/** Id of a fixture preset. */
export function presetId(key: string): PresetId {
  return PresetIdSchema.parse(key);
}

const GENERATOR = { id: GeneratorIdSchema.parse("beat-template"), params: { template: "normal" } };

/** A perfusing rhythm at 80 bpm. */
export function sinusDefinition(): RhythmDefinition {
  return {
    id: rhythmId("sinus"),
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 40, maxBpm: 180 },
    defaultAmplitudeMv: 1,
    generator: GENERATOR,
    shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 80, qrsMs: 90, pulseless: false },
    defaultVitals: { spo2: 98, systolic: 120, diastolic: 80, mean: 93, etco2: 38, rr: 16 },
  };
}

/** A non-perfusing rhythm with a rate; its default vitals are 0 and give no `hr`. */
export function fibrillationDefinition(): RhythmDefinition {
  return {
    id: rhythmId("ventricular-fibrillation"),
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 350 },
    defaultAmplitudeMv: 0.5,
    generator: { id: GeneratorIdSchema.parse("fibrillation"), params: { coarse: true } },
    shockAdvisory: { peakToPeakMv: 0.5, rateBpm: 300, qrsMs: 0, pulseless: true },
    defaultVitals: { spo2: 0, systolic: 0, diastolic: 0, mean: 0, etco2: 0, rr: 0 },
  };
}

/** A non-perfusing rhythm without a rate whose default vitals state `hr`. */
export function asystoleDefinition(): RhythmDefinition {
  return {
    id: rhythmId("asystole"),
    category: "nonPerfusing",
    defaultRateBpm: null,
    rateRange: null,
    defaultAmplitudeMv: 0,
    generator: { id: GeneratorIdSchema.parse("flat-line"), params: {} },
    shockAdvisory: { peakToPeakMv: 0, rateBpm: 0, qrsMs: 0, pulseless: true },
    defaultVitals: { hr: 12, spo2: 0, systolic: 0, diastolic: 0 },
  };
}

/** A perfusing rhythm without a rate. */
export function noRateDefinition(): RhythmDefinition {
  return { ...sinusDefinition(), id: rhythmId("no-rate"), defaultRateBpm: null, rateRange: null };
}

/** Preset with the vitals of a resting adult; it keeps the rhythm (the stable state of RP-05). */
export function normalPreset(): PresetDefinition {
  return {
    id: presetId("normal"),
    rhythmId: rhythmId("sinus"),
    rateBpm: 80,
    vitals: { hr: 80, spo2: 98, systolic: 120, diastolic: 80, etco2: 38, rr: 16 },
  };
}

/** Preset that switches to the sinus rhythm with the vitals after return of circulation. */
export function roscPreset(): PresetDefinition {
  return {
    id: presetId("rosc"),
    rhythmId: rhythmId("sinus"),
    vitals: { hr: 100, spo2: 92, systolic: 90, diastolic: 60, etco2: 35, rr: 20 },
  };
}

/** Preset that keeps the rhythm, trends the heart rate down with an ease-in-out shape and sets flags. */
export function slowingPreset(): PresetDefinition {
  return {
    id: presetId("slowing"),
    vitals: { hr: 40 },
    flags: { cprInProgress: true, motion: true },
    easing: "easeInOut",
  };
}

/** Preset that names a rhythm the catalogue does not have. */
export function brokenPreset(): PresetDefinition {
  return { id: presetId("broken"), rhythmId: rhythmId("not-in-catalogue"), vitals: {} };
}

/** A catalogue with the rhythms `sinus`, `ventricular-fibrillation`, `asystole`, `no-rate` and the presets `normal`, `rosc`, `slowing`, `broken`. */
export function fixtureCatalogue(): PatientCatalogue {
  const rhythms = new Map(
    [sinusDefinition(), fibrillationDefinition(), asystoleDefinition(), noRateDefinition()].map(
      (definition) => [definition.id, definition],
    ),
  );
  const presets = new Map(
    [normalPreset(), roscPreset(), slowingPreset(), brokenPreset()].map((preset) => [
      preset.id,
      preset,
    ]),
  );
  return {
    rhythm: (id) => rhythms.get(id),
    preset: (id) => presets.get(id),
  };
}

/** The vitals of a resting adult (the "Normal" preset values). */
export function normalVitals(): VitalValues {
  return {
    hr: 80,
    spo2: 98,
    systolic: 120,
    diastolic: 80,
    mean: 93,
    etco2: 38,
    rr: 16,
    temperatureC: 36.8,
    perfusionIndex: 4,
    cohb: 1,
    methb: 1,
  };
}

/** Pads, pulse oximeter probe and CO2 line are attached; the cuff is not. */
export function monitoredAttachments(): Attachments {
  return {
    pads: true,
    spo2Probe: true,
    nibpCuff: false,
    co2Line: true,
    tempProbe: false,
    ecgLeads: { set: "limb5", off: ["LL"] },
  };
}

/** Input for a sinus patient at session time 0 who captures at 70 mA with a pulse. */
export function patientStateInit(): PatientStateInit {
  return {
    rhythm: sinusDefinition(),
    seed: 1_234_567_890,
    atMs: 0,
    vitals: normalVitals(),
    attachments: monitoredAttachments(),
    cprQuality: 0.5,
    pacingResponse: {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
  };
}

/** A sinus patient at session time 0. */
export function sinusPatient(): PatientState {
  return createPatientState(patientStateInit());
}

/** A context and the fake session clock inside it. */
export interface FixtureContext {
  /** Context with the fixture catalogue, the clock and a seeded generator. */
  readonly context: PatientContext;
  /** The clock of the context; tests move it. */
  readonly clock: FakeClock;
}

/** A context with the fixture catalogue, a fake session clock at `startMs` and a seeded generator. */
export function fixtureContext(startMs = 0, seed = 7): FixtureContext {
  const clock = createFakeClock(startMs);
  return {
    context: { catalogue: fixtureCatalogue(), clock, rng: createSeededRng(seed) },
    clock,
  };
}
