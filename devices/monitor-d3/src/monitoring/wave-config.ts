import type { MonitorD3SetupProfile } from "@openresus/protocol";

import type { LeadSetting } from "../ecg-lead-table.js";

/**
 * The waveform configuration of the Monitor rows (D3-ECG-240 to D3-ECG-243, D3-CO2-021): wave 2
 * and wave 3 come from the wave fields of the setup profile of the `Lead Set` in force. `Resp` is
 * not a choice (D3-CO2-021); the rows change only with the lead set and the profile (D3-ECG-243).
 */

/** A waveform the wave fields can name (D3-ECG-241). */
export type WaveChoice = "ecg2" | "pleth" | "co2";

/** What a wave row shows: a choice, or nothing (D3-ECG-242). */
export type WaveRowKind = WaveChoice | "empty";

/** The kinds of wave 2 and wave 3 of the Monitor rows. */
export interface MonitorWaves {
  readonly wave2: WaveRowKind;
  readonly wave3: WaveRowKind;
}

/**
 * The waveform choices of a lead set (D3-ECG-241): `3-Lead` `Pleth`, `CO2`; `5-Lead` `ECG2`,
 * `Pleth`, `CO2`; no `Resp`.
 *
 * @param leadSet - The `Lead Set`.
 * @returns The choices in order.
 */
export function waveChoicesOf(leadSet: LeadSetting): readonly WaveChoice[] {
  return leadSet === "threeLead" ? ["pleth", "co2"] : ["ecg2", "pleth", "co2"];
}

/**
 * Wave 2 and wave 3 by the lead set in force (D3-ECG-240): the `3-Lead` pair `display.wave2ThreeLead`
 * and `display.wave3ThreeLead` (D3-SET-160, D3-SET-161), the `5-Lead` pair `display.wave2FiveLead`
 * and `display.wave3FiveLead` (D3-SET-162, D3-SET-163). Wave 3 naming the same waveform as wave 2
 * leaves the wave 3 row empty (D3-ECG-242, OQ-2187).
 *
 * @param display - The display group of the setup profile in force.
 * @param leadSet - The `Lead Set` in force.
 * @returns The two kinds.
 */
export function wavesOf(
  display: MonitorD3SetupProfile["display"],
  leadSet: LeadSetting,
): MonitorWaves {
  const [wave2, wave3] =
    leadSet === "threeLead"
      ? [display.wave2ThreeLead, display.wave3ThreeLead]
      : [display.wave2FiveLead, display.wave3FiveLead];
  return { wave2, wave3: wave3 === wave2 ? "empty" : wave3 };
}
