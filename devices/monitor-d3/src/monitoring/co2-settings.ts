import type { MonitorD3SetupProfile } from "@openresus/protocol";

/** The CO2 unit of the values, the limits and the scale (D3-CO2-012). */
export type Co2Unit = MonitorD3SetupProfile["co2"]["unit"];

/** The sweep speeds of the capnogram row in mm/s (D3-CO2-010). */
export type Co2Sweep = MonitorD3SetupProfile["co2"]["sweepMmPerS"];

/** How the capnogram is drawn (D3-CO2-009). */
export type Co2WaveType = MonitorD3SetupProfile["co2"]["waveType"];

/** `Apnea Time` in seconds (D3-CO2-016). */
export type ApneaTime = MonitorD3SetupProfile["co2"]["apneaTimeS"];

/** `Operating Mode` (D3-CO2-015): `Measure` at every switch-on. */
export type Co2OperatingMode = "measure" | "standby";

/** The capnogram sweep speeds in the order of the list (D3-CO2-010). */
export const CO2_SWEEPS: readonly Co2Sweep[] = [6.25, 12.5, 25];

/** The scales in mmHg (D3-CO2-011). */
export const CO2_SCALES_MMHG: readonly MonitorD3SetupProfile["co2"]["scaleMmHg"][] = [
  15, 20, 25, 40, 50, 60, 80,
];

/** The scales in kPa (D3-CO2-011). */
export const CO2_SCALES_KPA: readonly MonitorD3SetupProfile["co2"]["scaleKpa"][] = [
  2, 2.5, 3.5, 5, 7, 8, 10,
];

/** The apnea times in the order of the list (D3-CO2-016): 10 s to 40 s in steps of 5 s. */
export const APNEA_TIMES: readonly ApneaTime[] = [10, 15, 20, 25, 30, 35, 40];

/** The capnogram wave types in the order of the list (D3-CO2-009). */
export const CO2_WAVE_TYPES: readonly Co2WaveType[] = ["draw", "fill"];

/** The operating modes in the order of the list (D3-CO2-015). */
export const CO2_OPERATING_MODES: readonly Co2OperatingMode[] = ["measure", "standby"];

/** kPa from mmHg (D3-CO2-004). */
export const KPA_PER_MMHG = 0.1333;

/**
 * Everything the trainee changes in `CO2 Setup` and its `Others` panel (D3-PWR-091): it lives in the
 * trainee settings and starts from the profile at every switch-on (D3-SET-151 to D3-SET-155).
 */
export interface Co2Settings {
  /** `Sweep` of the capnogram row (D3-SET-151). */
  readonly sweepMmPerS: Co2Sweep;
  /** `Scale` in the unit in force: mmHg or kPa, the list of the unit (D3-SET-152, D3-SET-153). */
  readonly scale: number;
  /** `Apnea Time` in seconds (D3-SET-154). */
  readonly apneaTimeS: ApneaTime;
  /** `Wave Type` (D3-SET-155). */
  readonly waveType: Co2WaveType;
  /** `Operating Mode`: `Measure` at every switch-on (D3-CO2-015); not in the profile. */
  readonly operatingMode: Co2OperatingMode;
}

/**
 * The CO2 settings at a switch-on (D3-SET-151 to D3-SET-155): the scale is the one of the unit of
 * the profile (D3-SET-152 in mmHg, D3-SET-153 in kPa).
 *
 * @param profile - The setup profile in force.
 * @returns The settings.
 */
export function initialCo2Settings(profile: MonitorD3SetupProfile): Co2Settings {
  const { co2 } = profile;
  return {
    sweepMmPerS: co2.sweepMmPerS,
    scale: co2.unit === "kPa" ? co2.scaleKpa : co2.scaleMmHg,
    apneaTimeS: co2.apneaTimeS,
    waveType: co2.waveType,
    operatingMode: "measure",
  };
}

/**
 * The scale list of a unit (D3-CO2-011).
 *
 * @param unit - The CO2 unit of the profile in force.
 * @returns The scales in order.
 */
export function scalesOf(unit: Co2Unit): readonly number[] {
  return unit === "kPa" ? CO2_SCALES_KPA : CO2_SCALES_MMHG;
}

/**
 * The scale top in mmHg, which the capnogram is drawn against (D3-CO2-008, D3-CO2-011).
 *
 * @param scale - `Scale` in the unit in force.
 * @param unit - The CO2 unit of the profile in force.
 * @returns The value of the scale top in mmHg.
 */
export function scaleMmHgOf(scale: number, unit: Co2Unit): number {
  return unit === "kPa" ? scale / KPA_PER_MMHG : scale;
}

/**
 * A CO2 value in the unit in force as the screen writes it (D3-CO2-004): an integer in mmHg, one
 * decimal in kPa (kPa = mmHg x 0.1333).
 *
 * @param mmHg - The value in mmHg.
 * @param unit - The CO2 unit of the profile in force.
 * @returns The text.
 */
export function co2ValueText(mmHg: number, unit: Co2Unit): string {
  return unit === "kPa" ? (mmHg * KPA_PER_MMHG).toFixed(1) : String(Math.round(mmHg));
}
