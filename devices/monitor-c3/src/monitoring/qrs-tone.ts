import type { MonitorC3SetupProfile } from "@openresus/protocol";

import type { SpeakerLevel } from "../menus/softkey-label.js";
import type { SoftkeyMenuDefinition } from "../menus/softkey-menu.js";
import type { Volume } from "../sound/gain.js";

/** The id of the QRS softkey context menu (C3-ECG-024). */
export const QRS_MENU_ID = "qrs";

/** The volumes the softkey steps through, from `Off` up (C3-ECG-024, C3-SND-007). */
export const QRS_VOLUMES: readonly Volume[] = ["off", 4, 6, 8, 10];

/** The entry ids of the QRS menu, by volume. */
const ENTRY_ID_OF_VOLUME: ReadonlyMap<Volume, string> = new Map<Volume, string>([
  ["off", "off"],
  [4, "4"],
  [6, "6"],
  [8, "8"],
  [10, "10"],
]);

/**
 * The QRS softkey context menu on softkey 1 in monitoring mode: a column standing above the slot
 * with the rows `10`, `8`, `6`, `4`, `Off` from top to bottom; `Off` is highlighted when it opens,
 * whatever the volume was, and every highlighted row applies at once. A further press of the
 * softkey moves one row up and wraps from `10` to `Off`; the jog dial stops at both ends and
 * clockwise is a larger volume (C3-ECG-024, C3-SND-007, MO01 to MO05, OQ-589). The softkey works
 * only while `qrsPulseTone.enabled` is on (C3-ECG-025).
 */
export const QRS_SOFTKEY_MENU: SoftkeyMenuDefinition = {
  id: QRS_MENU_ID,
  slot: 1,
  modes: ["monitoring"],
  entries: [
    { id: "10", textKey: "device.monitorC3.menu.qrs.v10" },
    { id: "8", textKey: "device.monitorC3.menu.qrs.v8" },
    { id: "6", textKey: "device.monitorC3.menu.qrs.v6" },
    { id: "4", textKey: "device.monitorC3.menu.qrs.v4" },
    { id: "off", textKey: "device.monitorC3.menu.qrs.off" },
  ],
  initialIndex: 4,
  appliesAtOnce: true,
  clockwiseMoves: "up",
  wraps: false,
  enabledBy: (setup: MonitorC3SetupProfile): boolean => setup.qrsPulseTone.enabled,
};

/**
 * The volume an entry of the QRS menu stands for.
 *
 * @param entryId - The id of an entry.
 * @returns The volume, or `undefined` for an unknown entry.
 */
export function volumeOfEntry(entryId: string): Volume | undefined {
  return QRS_VOLUMES.find((volume) => ENTRY_ID_OF_VOLUME.get(volume) === entryId);
}

/**
 * The speaker symbol of a volume: crossed speaker `Off`, plain speaker `4`, one wave `6`, two waves
 * `8`, three waves `10` (C3-ECG-023).
 *
 * @param volume - The applied QRS volume.
 * @returns The symbol.
 */
export function speakerLevelOf(volume: Volume): SpeakerLevel {
  if (volume === "off") {
    return "crossed";
  }
  if (volume >= 10) {
    return "threeWaves";
  }
  if (volume >= 8) {
    return "twoWaves";
  }
  return volume >= 6 ? "oneWave" : "plain";
}

/** The pitch of the QRS tone of the factory setting: about 431 Hz (C3-ECG-022). */
export const QRS_TONE_HZ = 431;

/** With `Dynamic` the pitch follows SpO2: 400 Hz at 50 % rising linearly to 1000 Hz at 100 % (OQ-588). */
const DYNAMIC_PITCH = { lowHz: 400, highHz: 1000, lowSpo2: 50, highSpo2: 100 } as const;

/**
 * The pitch of the QRS or pulse tone with `qrsPulseTone.dynamic` on (C3-ECG-022, OQ-588).
 *
 * @param spo2 - The SpO2 value in percent.
 * @returns The pitch in Hz, from 400 Hz at 50 % and below to 1000 Hz at 100 %.
 */
export function dynamicPitchOf(spo2: number): number {
  const { lowHz, highHz, lowSpo2, highSpo2 } = DYNAMIC_PITCH;
  const share = Math.min(Math.max((spo2 - lowSpo2) / (highSpo2 - lowSpo2), 0), 1);
  return lowHz + share * (highHz - lowHz);
}
