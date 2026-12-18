import { z } from "zod";

import {
  C3_CO2_SCALES_MAX_MMHG,
  C3_CO2_SPEEDS_MM_PER_S,
  C3_CURVE_SPEEDS_MM_PER_S,
  C3_DESTINATION_KINDS,
  C3_ECG_AMPLIFICATIONS,
  C3_MAX_DESTINATION_COUNT,
  C3_LANGUAGES,
  C3_NIBP_INTERVALS_MIN,
  C3_OXIMETRY_AVERAGINGS,
  C3_PRESHOCK_CPR_COMPRESSIONS,
  C3AccessCodeSchema,
  C3BatterySettingSchema,
  C3DestinationNameSchema,
  C3EnergySchema,
  C3MetronomeAutostartSchema,
  C3OptionalVolumeSchema,
  C3ToneVariantSchema,
  C3QrsToneStepSchema,
  C3VolumeSchema,
  steppedInt,
} from "./setup-values.js";

/** System settings (C3-SET-010). */
export const SystemSetupSchema = z.strictObject({
  /** Language of the device screen: the locales that have a catalogue. */
  language: z.enum(C3_LANGUAGES),
});

/** Display settings (C3-SET-023). */
export const DisplaySetupSchema = z.strictObject({
  /** `default` is the light palette, `inverted` the dark one (the night palette is not simulated). */
  colours: z.enum(["default", "inverted"]),
});

/** ECG settings (C3-SET-040 to C3-SET-043, C3-SET-048, C3-SET-051). */
export const EcgSetupSchema = z.strictObject({
  /** Sweep speed in mm per second. */
  speedMmPerS: z.literal(C3_CURVE_SPEEDS_MM_PER_S),
  /** Amplification of the curve: `auto` or a factor. */
  amplitude: z.union([z.literal("auto"), z.literal(C3_ECG_AMPLIFICATIONS)]),
  /** Whether the QRS marker is shown. */
  qrsMarker: z.boolean(),
  /** Whether lead DE appears when a valid ECG is detected. */
  autoCurve: z.boolean(),
  /** Whether the 20 Hz filter is on. */
  filter20Hz: z.boolean(),
  /** The colour code of the ECG cable: `code1` (R, L, F, N) or `code2` (RA, LA, LL, RL). */
  electrodeCode: z.enum(["code1", "code2"]),
});

/** QRS and pulse tone settings (C3-SET-044 to C3-SET-047, C3-SET-057). */
export const QrsPulseToneSetupSchema = z.strictObject({
  /** Whether the QRS/pulse tone softkey works (the tone itself is off at every switch-on). */
  enabled: z.boolean(),
  /** Whether the pitch follows SpO2. */
  dynamic: z.boolean(),
  /** Volume, 3 to 10. */
  volume: C3VolumeSchema,
  /** The variant of the QRS tone. */
  qrsTone: C3ToneVariantSchema,
  /** The variant of the pulse tone. */
  pulseTone: C3ToneVariantSchema,
});

/** Oximetry settings (C3-SET-055, C3-SET-056, C3-SET-060). */
export const OximetrySetupSchema = z.strictObject({
  /** Sweep speed of the pleth curve in mm per second. */
  speedMmPerS: z.literal(C3_CURVE_SPEEDS_MM_PER_S),
  /** Whether the pleth appears with valid values. */
  autoCurve: z.boolean(),
  /** Averaging time. */
  averaging: z.enum(C3_OXIMETRY_AVERAGINGS),
});

/** CO2 settings (C3-SET-065 to C3-SET-068). */
export const Co2SetupSchema = z.strictObject({
  /** Sweep speed of the CO2 curve in mm per second. */
  speedMmPerS: z.literal(C3_CO2_SPEEDS_MM_PER_S),
  /** Upper end of the CO2 scale in mmHg. */
  scaleMaxMmHg: z.literal(C3_CO2_SCALES_MAX_MMHG),
  /** Whether the curve appears with valid values. */
  autoCurve: z.boolean(),
  /** Unit of the CO2 values. */
  unit: z.enum(["mmHg", "kPa"]),
});

/** NIBP settings (C3-SET-070 to C3-SET-076). */
export const NibpSetupSchema = z.strictObject({
  /** Interval of the automatic measurement in minutes. */
  autoIntervalMin: z.literal(C3_NIBP_INTERVALS_MIN),
  /** Whether the interval measurement starts when `Start` is pressed in the NIBP menu. */
  autoEnabled: z.boolean(),
  /** The patient mode a mission starts with. */
  initialPatient: z.enum(["adult", "child", "neonate"]),
  /** Initial cuff pressure for an adult in mmHg, 120 to 280 in steps of 10. */
  initialPressureAdultMmHg: steppedInt(120, 280, 10),
  /** Initial cuff pressure for a child in mmHg, 80 to 170 in steps of 10. */
  initialPressureChildMmHg: steppedInt(80, 170, 10),
  /** Initial cuff pressure for a neonate in mmHg, 60 to 140 in steps of 10. */
  initialPressureNeonateMmHg: steppedInt(60, 140, 10),
  /** The R-wave gating indicator (no effect on the measurement). */
  rWaveGating: z.boolean(),
});

/** Defibrillation settings (C3-SET-080 to C3-SET-089, C3-SET-096). */
export const DefibSetupSchema = z.strictObject({
  /** Energy at the first manual entry of a mission in joules, or `off` (the manual area decides). */
  autoEnergyManualAdultJ: z.union([z.literal("off"), C3EnergySchema]),
  /** Whether `Assess heart rhythm` is shown after the last shock. */
  reminderAnalyse: z.boolean(),
  /** Energy of the AED shocks in joules. */
  autoEnergyAedAdultJ: C3EnergySchema,
  /** Whether the AED energy is locked (off: selectable as in manual mode). */
  aedEnergyLocked: z.boolean(),
  /** Number of compressions of the preShock CPR, or `none`. */
  preShockCprCompressions: z.union([z.literal("none"), z.literal(C3_PRESHOCK_CPR_COMPRESSIONS)]),
  /** Whether the metronome runs during the preShock CPR. */
  preShockCprMetronome: z.boolean(),
  /** Whether the AED analysis starts by itself after a 3 s warning. */
  aedAnalysisAutostart: z.boolean(),
  /** Whether the rising charging tone sounds in AED mode. */
  chargingToneAed: z.boolean(),
  /** Whether the rising charging tone sounds in manual mode. */
  chargingToneManual: z.boolean(),
});

/** CPR metronome settings (C3-SET-100 to C3-SET-105, C3-SET-108 to C3-SET-110, C3-SET-112, C3-SET-113). */
export const MetronomeSetupSchema = z.strictObject({
  /** Adult compression rate per minute, 80 to 120 in steps of 5. */
  adultCompressionRatePerMin: steppedInt(80, 120, 5),
  /** Adult ventilation pause in seconds at 30:2, 3 to 6. */
  adultVentilation30to2S: z.int().min(3).max(6),
  /** Child compression rate per minute, 80 to 140 in steps of 5. */
  childCompressionRatePerMin: steppedInt(80, 140, 5),
  /** Child ventilation pause in seconds at 15:2, 3 to 8. */
  childVentilation15to2S: z.int().min(3).max(8),
  /** Child ventilation pause in seconds at 30:2, 3 to 8. */
  childVentilation30to2S: z.int().min(3).max(8),
  /** Length of the resuscitation protocol interval in minutes (CPR timer and reminders). */
  cprIntervalMin: z.union([z.literal(2), z.literal(3)]),
  /** Whether the remaining CPR cycle is shown as a pie chart. */
  cprCycleShown: z.boolean(),
  /** Volume of the compression tone, 3 to 10. */
  compressionToneVolume: C3VolumeSchema,
  /** Volume of the ventilation tone, `off` or 3 to 10. */
  ventilationToneVolume: C3OptionalVolumeSchema,
  /** The mode the metronome starts in when AED mode is called up. */
  autostartAed: C3MetronomeAutostartSchema,
  /** The mode the metronome starts in when manual mode is entered. */
  autostartManual: C3MetronomeAutostartSchema,
});

/** Spoken prompts (C3-SET-106, C3-SET-107). */
export const VoiceSetupSchema = z.strictObject({
  /** Whether the spoken messages play in AED mode. */
  aedPrompts: z.boolean(),
  /** Volume, `off` or 3 to 10. */
  volume: C3OptionalVolumeSchema,
});

/** Authorisation (C3-SET-120, C3-SET-122). */
export const AccessSetupSchema = z.strictObject({
  /** Whether manual mode needs the `MAN. DEFIB.` code. */
  manualDefibCodeRequired: z.boolean(),
  /** The code: four digits, kept as text so that leading zeros survive. */
  manualDefibCode: C3AccessCodeSchema,
});

/** Simulation settings, applied at once (C3-SET-140 to C3-SET-142, C3-SET-145 to C3-SET-147, C3-SET-155, C3-SET-159). */
export const SimulationSetupSchema = z.strictObject({
  /** Battery slot 1 (display module). */
  battery1: C3BatterySettingSchema,
  /** Battery slot 2 (patient module). */
  battery2: C3BatterySettingSchema,
  /** Battery slot 3 (therapy module). */
  battery3: C3BatterySettingSchema,
  /** Whether external power (mains or 12 V DC) is connected. */
  mains: z.boolean(),
  /** Result of the self-test at the next switch-on. */
  selfTestResult: z.enum(["pass", "fail"]),
  /** Duration of a NIBP measurement: realistic or the short demonstration profile. */
  nibpDurationProfile: z.enum(["realistic", "demo"]),
  /** How the device starts: `instant` skips the whole start-up sequence, `realistic` takes 21 s (C3-PWR-095). */
  startMode: z.enum(["instant", "realistic"]),
  /** The step of the QRS/pulse tone at every switch-on: `off` (the device's own value) or a softkey step (C3-SET-159). */
  qrsToneAtSwitchOn: C3QrsToneStepSchema,
});

/** One destination of the phone book (C3-SET-157). */
export const TelemetryDestinationSchema = z.strictObject({
  /** Name shown in the destination dialog and reported as the site, 1 to 14 characters. */
  name: C3DestinationNameSchema,
  /** The recipient type: only its type text differs (C3-TX-004). */
  kind: z.enum(C3_DESTINATION_KINDS),
});

/** Telemetry settings, the destinations of the 12-lead ECG `Send` (C3-SET-156 to C3-SET-158). */
export const TelemetrySetupSchema = z
  .strictObject({
    /** The phone book: up to 50 destinations in the order of the dialog. */
    destinations: z.array(TelemetryDestinationSchema).max(C3_MAX_DESTINATION_COUNT),
    /** Name of the destination the dialog highlights first, or `null` for the first row. */
    defaultDestination: C3DestinationNameSchema.nullable(),
  })
  .refine(
    (telemetry) =>
      telemetry.defaultDestination === null ||
      telemetry.destinations.some(
        (destination) => destination.name === telemetry.defaultDestination,
      ),
    {
      message: "The default destination must be one of the destinations",
      path: ["defaultDestination"],
    },
  );
