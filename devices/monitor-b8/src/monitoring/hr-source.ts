import type { MonitorB8SetupProfile } from "@openresus/protocol";

import type { EcgChannel } from "./ecg-channel.js";

/** A source of the heart rate and of the beat tone: the ECG or the pleth (B8-ECG-024, B8-ECG-031). */
export type BeatKind = "ecg" | "pleth";

/**
 * The source the HR window uses (B8-ECG-024, B8-ECG-025): `ECG` and `Pleth` as set; `AUTO` takes the
 * ECG until the channel has changed to the pulse rate, and the label follows the source in use.
 *
 * @param setting - `ecg.primaryHrSource`.
 * @param ecg - The ECG channel.
 * @returns The source in use.
 */
export function hrSourceOf(
  setting: MonitorB8SetupProfile["ecg"]["primaryHrSource"],
  ecg: EcgChannel,
): BeatKind {
  if (setting === "auto") {
    return ecg.autoPleth ? "pleth" : "ecg";
  }
  return setting;
}

/**
 * The source of the beat tone and of the heart symbol (B8-ECG-031): `Primary HR` is the source in
 * use for the HR.
 *
 * @param setting - `ecg.beatSource`.
 * @param hrSource - The source in use for the HR.
 * @returns The beat source.
 */
export function beatSourceOf(
  setting: MonitorB8SetupProfile["ecg"]["beatSource"],
  hrSource: BeatKind,
): BeatKind {
  return setting === "primaryHr" ? hrSource : setting;
}
