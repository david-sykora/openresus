import type { TranslationKey, Translator } from "@openresus/i18n";

import { localTimeOfDay } from "../local-time.js";
import { fillCodePlaces } from "../machine/index.js";
import { plainText } from "../plain-text.js";

import type { MessageLine } from "../machine/index.js";
import type { MessageParams } from "../messages/message-model.js";

const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * The time of day as `HH:MM:SS` (C3-SCR-009): the wall clock of the host in its time zone
 * (C3-PWR-072, OQ-513, OQ-528).
 *
 * @param wallEpochMs - Wall clock time in milliseconds since the epoch.
 * @returns For example `16:14:03`.
 */
export function timeOfDayText(wallEpochMs: number): string {
  const { hours, minutes, seconds } = localTimeOfDay(wallEpochMs);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * The deployment time since the switch-on: `m:ss` below one hour and `h:mm:ss` from one hour
 * (C3-SCR-009: `0:21`, `12:03`, `1:20:16`).
 *
 * @param missionMs - Milliseconds since the switch-on press.
 * @returns The text.
 */
export function missionTimeText(missionMs: number): string {
  const total = Math.floor(Math.max(0, missionMs) / MILLISECONDS_PER_SECOND);
  const hours = Math.floor(total / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = total % SECONDS_PER_MINUTE;
  return hours === 0
    ? `${String(minutes)}:${pad(seconds)}`
    : `${String(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

const MMHG_TO_KPA = 0.1333;

/**
 * The CO2 value in kPa with one decimal, from mmHg (kPa = mmHg x 0.1333, C3-CO2-003, C3-SET-139).
 *
 * @param mmHg - The value in mmHg.
 * @returns The value in kPa, rounded to one decimal.
 */
export function kpaOfMmHg(mmHg: number): number {
  return Math.round(mmHg * MMHG_TO_KPA * 10) / 10;
}

/** The text of a limit that is off (C3-SCR-032). */
export const LIMIT_OFF_TEXT = "--";

/**
 * The number text of a CO2 value in the unit of the field: an integer in mmHg, one decimal in kPa
 * with the decimal separator of the language (C3-SCR-034).
 *
 * @param i18n - Translator of the session language.
 * @param mmHg - The value in mmHg.
 * @param unit - The unit of the field.
 * @returns The text.
 */
export function co2ValueText(i18n: Translator, mmHg: number, unit: "mmHg" | "kPa"): string {
  return unit === "mmHg"
    ? String(mmHg)
    : i18n.formatNumber(kpaOfMmHg(mmHg), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function param(params: MessageParams, name: string): string | number {
  return new Map(Object.entries(params)).get(name) ?? "";
}

/**
 * The text of a message with its parameters: the catalogue text of the key with the placeholders
 * filled (`ECG electrode {x} loose`, `System Power-down in {n} sec`); any other text as it is.
 *
 * @param i18n - Translator of the session language.
 * @param key - A catalogue key of a message.
 * @param params - The values of the placeholders.
 * @returns The text.
 */
export function messageText(i18n: Translator, key: TranslationKey, params: MessageParams): string {
  if (key === "device.monitorC3.msg.ecgElectrodeLoose") {
    return i18n.t(key, { x: param(params, "x") });
  }
  if (
    key === "device.monitorC3.msg.systemPowerDown" ||
    key === "device.monitorC3.msg.metronomeVolume"
  ) {
    return i18n.t(key, { n: param(params, "n") });
  }
  return plainText(i18n, key);
}

/**
 * The text of the message line: the item with its parameters; the code prompt shows the digits
 * entered so far in place of its `_` (C3-PWR-082, OQ-559).
 *
 * @param i18n - Translator of the session language.
 * @param line - The message line.
 * @returns The text.
 */
export function messageLineText(i18n: Translator, line: MessageLine): string {
  const text = messageText(i18n, line.item.textKey, line.item.entry.params);
  return line.item.entry.key === "enterCode" ? fillCodePlaces(text, line.codeDigits) : text;
}
