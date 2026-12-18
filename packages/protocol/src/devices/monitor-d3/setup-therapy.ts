import { z } from "zod";

import {
  D3_ADULT_DEFAULT_ENERGIES_J,
  D3_AUTO_DISARM_TIMES_S,
  D3_ENERGIES_J,
  D3_PACER_OUTPUT_STEPS_MA,
  D3_PACER_PULSE_WIDTHS_MS,
  D3_PED_DEFAULT_ENERGIES_J,
  D3_PED_ENERGIES_J,
  D3CprTimeSchema,
  D3LevelSchema,
  D3OptionalCprTimeSchema,
  D3PasswordSchema,
  MONITOR_D3_MAX_PACING_CURRENT_MA,
  MONITOR_D3_MAX_PACING_RATE_PPM,
  MONITOR_D3_MIN_PACING_RATE_PPM,
  steppedInt,
} from "./setup-values.js";

/** The ways to start a shock: `direct`, `confirmed` with a dialog, or with a `password` (D3-SET-030). */
const THERAPY_ACCESS = z.enum(["direct", "confirmed", "password"]);

/** The CPR modes of one patient category (D3-SET-458, D3-SET-459). */
const CPR_MODE = z.enum(["30:2", "15:2", "compressionOnly"]);

/** Manual defibrillation, synchronisation and therapy access (D3-SET-030, D3-SET-031, D3-SET-450 to D3-SET-456, D3-SET-490, D3-SET-491). */
export const ManualSetupSchema = z.strictObject({
  /** How Manual Defib and Pacer mode are entered (D3-SET-030). */
  therapyAccess: THERAPY_ACCESS,
  /** The password of the access `password`: four digits as text, kept with every access value (D3-SET-031, D3-SET-008). */
  therapyPassword: D3PasswordSchema,
  /** The default energy of the adult category in joules (D3-SET-450). */
  defaultEnergyAdu: z.literal(D3_ADULT_DEFAULT_ENERGIES_J),
  /** The default energy of the paediatric category in joules (D3-SET-451). */
  defaultEnergyPed: z.literal(D3_PED_DEFAULT_ENERGIES_J),
  /** The time in seconds after which a charge is removed (D3-SET-452). */
  autoDisarmS: z.literal(D3_AUTO_DISARM_TIMES_S),
  /** The auxiliary parameter row of the manual screen, or `off` (D3-SET-453). */
  monitorPara: z.enum(["spo2", "nibp", "co2", "off"]),
  /** The volume of the charge tone (D3-SET-454). */
  chargeToneVolume: D3LevelSchema,
  /** Whether the contact impedance indicator is on (D3-SET-455). */
  impedanceIndicator: z.boolean(),
  /** The maximum energy in joules; 360 is the only choice (D3-SET-456). */
  maxEnergy: z.literal(360),
  /** Whether Sync stays on after a shock (D3-SET-490). */
  syncAfterShock: z.boolean(),
  /** Whether the remote sync input is on (D3-SET-491). */
  remoteSync: z.boolean(),
});

/** Message of a shock series whose energies fall. */
const ENERGY_ORDER_MESSAGE = "The energy of a shock must not be lower than the one before it";

/** The group `aed` before its cross-field rules (D3-SET-400 to D3-SET-413). */
const AedShapeSchema = z.strictObject({
  /** The number of shocks of a series (D3-SET-400). */
  shockSeries: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** The first adult energy in joules (D3-SET-401). */
  energyAdu1: z.literal(D3_ADULT_DEFAULT_ENERGIES_J),
  /** The second adult energy: from the first to 360 J (D3-SET-402). */
  energyAdu2: z.literal(D3_ENERGIES_J),
  /** The third adult energy: from the second to 360 J (D3-SET-403). */
  energyAdu3: z.literal(D3_ENERGIES_J),
  /** The first paediatric energy in joules (D3-SET-404). */
  energyPed1: z.literal(D3_PED_DEFAULT_ENERGIES_J),
  /** The second paediatric energy: from the first to 100 J (D3-SET-405). */
  energyPed2: z.literal(D3_PED_ENERGIES_J),
  /** The third paediatric energy: from the second to 100 J (D3-SET-406). */
  energyPed3: z.literal(D3_PED_ENERGIES_J),
  /** The time in seconds after which a charge is removed (D3-SET-407). */
  autoDisarmS: z.literal(D3_AUTO_DISARM_TIMES_S),
  /** The length of the CPR time in seconds (D3-SET-408). */
  cprTimeS: D3CprTimeSchema,
  /** What `No Shock Advised` leads to: `monitor` or `cpr` (D3-SET-409). */
  nsaAction: z.enum(["monitor", "cpr"]),
  /** Whether the voice prompts are on (D3-SET-410). */
  voicePrompts: z.boolean(),
  /** The volume of the voice prompts (D3-SET-411). */
  voiceVolume: D3LevelSchema,
  /** The interval of the repeated voice prompts in seconds, or `off` (D3-SET-412). */
  voicePromptIntervalS: D3OptionalCprTimeSchema,
  /** The length of the initial CPR time in seconds, or `off` (D3-SET-413). */
  initialCprTimeS: D3OptionalCprTimeSchema,
});

/**
 * The group `aed` (D3-SET-400 to D3-SET-413). The energies of a series do not fall: energy 1 is at
 * most energy 2, which is at most energy 3, for the adult and for the paediatric category (06
 * "Configuration").
 */
export const AedSetupSchema = AedShapeSchema.refine(
  (aed) => aed.energyAdu1 <= aed.energyAdu2 && aed.energyAdu2 <= aed.energyAdu3,
  { message: ENERGY_ORDER_MESSAGE, path: ["energyAdu2"] },
).refine((aed) => aed.energyPed1 <= aed.energyPed2 && aed.energyPed2 <= aed.energyPed3, {
  message: ENERGY_ORDER_MESSAGE,
  path: ["energyPed2"],
});

/** Pacer settings (D3-SET-500 to D3-SET-504). */
export const PacerSetupSchema = z.strictObject({
  /** The rate in pulses per minute, 30 to 210 in steps of 5 (D3-SET-500). */
  rate: steppedInt(MONITOR_D3_MIN_PACING_RATE_PPM, MONITOR_D3_MAX_PACING_RATE_PPM, 5),
  /** The output in milliamperes, 0 to 200 (D3-SET-501). */
  output: z.int().min(0).max(MONITOR_D3_MAX_PACING_CURRENT_MA),
  /** The step of the output key in milliamperes (D3-SET-502). */
  outputStep: z.literal(D3_PACER_OUTPUT_STEPS_MA),
  /** The mode the pacer starts in (D3-SET-503). */
  defaultMode: z.enum(["demand", "fixed"]),
  /** The pulse width in milliseconds; stored, with no visible effect (D3-SET-504, OQ-2334). */
  pulseWidth: z.literal(D3_PACER_PULSE_WIDTHS_MS),
});

/** CPR metronome settings (D3-SET-457 to D3-SET-459). */
export const CprSetupSchema = z.strictObject({
  /** Whether the CPR metronome is on (D3-SET-457). */
  metronome: z.boolean(),
  /** The CPR mode of the adult category (D3-SET-458). */
  modeAdu: CPR_MODE,
  /** The CPR mode of the paediatric category (D3-SET-459). */
  modePed: CPR_MODE,
});
