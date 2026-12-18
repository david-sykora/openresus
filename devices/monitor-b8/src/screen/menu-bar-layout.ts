import { boxOf } from "./layout.js";

import type { ScreenBox } from "./layout.js";
import type { ScreenPalette } from "./theme.js";

/**
 * The geometry of the main menu bar (B8-SCR-049 to B8-SCR-064): every key spans y 958..1019, the x
 * ranges are those of 02. A gap between two keys shows the background (B8-SCR-062).
 */

/** The first and last row of every key (B8-SCR-062). */
export const KEY_TOP = 958;
export const KEY_BOTTOM = 1019;

/** The ids of the twelve keys, left to right. */
export type MenuKeyId =
  | "home"
  | "alarmsSetup"
  | "monitorSetup"
  | "procedures"
  | "dataPages"
  | "trends"
  | "printWaveforms"
  | "freezeSnapshot"
  | "nibpStart"
  | "nibpAuto"
  | "zeroAll"
  | "audioPause";

/** The fill group of a key: the tokens of B8-SCR-064. */
export type KeyFill = keyof Pick<
  ScreenPalette,
  | "homeKey"
  | "setupKey"
  | "navKey"
  | "quickKey"
  | "quickKeyActive"
  | "audioKeyIdle"
  | "audioKeyAlarm"
>;

/** The first and last column of a key and its fill while it is idle. */
export interface KeySpec {
  readonly id: MenuKeyId;
  readonly left: number;
  readonly right: number;
  readonly fill: KeyFill;
}

/** The keys left to right (B8-SCR-049 to B8-SCR-061). */
export const KEY_SPECS: readonly KeySpec[] = [
  { id: "home", left: 10, right: 100, fill: "homeKey" },
  { id: "alarmsSetup", left: 107, right: 210, fill: "setupKey" },
  { id: "monitorSetup", left: 217, right: 319, fill: "setupKey" },
  { id: "procedures", left: 329, right: 429, fill: "navKey" },
  { id: "dataPages", left: 434, right: 533, fill: "navKey" },
  { id: "trends", left: 540, right: 640, fill: "navKey" },
  { id: "printWaveforms", left: 648, right: 751, fill: "quickKey" },
  { id: "freezeSnapshot", left: 754, right: 857, fill: "quickKey" },
  { id: "nibpStart", left: 863, right: 966, fill: "quickKey" },
  { id: "nibpAuto", left: 969, right: 1071, fill: "quickKey" },
  { id: "zeroAll", left: 1074, right: 1177, fill: "quickKey" },
  { id: "audioPause", left: 1182, right: 1273, fill: "audioKeyIdle" },
];

/**
 * The box of a key.
 *
 * @param spec - The key.
 * @returns The box, `x a..b, y 958..1019`.
 */
export function keyBox(spec: KeySpec): ScreenBox {
  return boxOf(spec.left, KEY_TOP, spec.right, KEY_BOTTOM);
}

/** The line pitch of a two-line key label, centred as a block: capitals at y 971 and 996 (B8-SCR-063). */
export const KEY_LINE_PITCH_PX = 25;

/**
 * The house icon of the Home key: a house of 24 x 22 px with a separate roof chevron whose apex is
 * 3 px above the apex of the house, so the group is 24 x 27 px (B8-SCR-049); the chevron has a stroke of 2 px.
 */
export const HOME_ICON = {
  width: 24,
  height: 27,
  houseTop: 5,
  chevronStroke: 2,
} as const;

/** The outline bell of the audio pause key: 20 x 22 px, stroke 2 px, no fill (B8-SCR-061). */
export const BELL_ICON = { width: 20, height: 22, stroke: 2 } as const;
