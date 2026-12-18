import { z } from "zod";

import { MAX_TRANSITION_MS } from "@openresus/protocol";

import type { KeyValueStore } from "../../services/app-services.js";

/** Storage key of the change-time choice (MD-05). */
export const CHANGE_TIME_STORAGE_KEY = "openresus.controlPanel.changeTime.v2";

/** The preset change times in milliseconds. */
export const CHANGE_TIME_OPTIONS_MS = [0, 30_000, 60_000, 120_000] as const;

/** A custom change time moves in steps of this many milliseconds (MD-05). */
export const CHANGE_TIME_STEP_MS = 5_000;

/** The longest change time, 60:00; the protocol accepts exactly this much (MD-05). */
export const MAX_CHANGE_TIME_MS = MAX_TRANSITION_MS;

/** A change time in milliseconds: a whole multiple of 5 s from 0 to 60:00 (MD-05). */
export type ChangeTimeMs = number;

/** Validates a change time (MD-05). */
export const ChangeTimeSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_CHANGE_TIME_MS)
  .multipleOf(CHANGE_TIME_STEP_MS);

function parseStored(raw: string): ChangeTimeMs | undefined {
  if (!/^\d+$/u.test(raw)) {
    return undefined;
  }
  const parsed = ChangeTimeSchema.safeParse(Number(raw));
  return parsed.success ? parsed.data : undefined;
}

/** Reads the change time; a missing or invalid value is immediate (0) (MD-05). */
export function readChangeTimeMs(store: KeyValueStore): ChangeTimeMs {
  const current = store.getItem(CHANGE_TIME_STORAGE_KEY);
  return current === null ? 0 : (parseStored(current) ?? 0);
}

/** Writes the change time for this browser. */
export function writeChangeTimeMs(store: KeyValueStore, value: ChangeTimeMs): void {
  store.setItem(CHANGE_TIME_STORAGE_KEY, String(value));
}

/** Whether `value` is one of the preset change times. */
export function isPresetChangeTime(value: ChangeTimeMs): boolean {
  return CHANGE_TIME_OPTIONS_MS.some((option) => option === value);
}

/** Parses a segmented-control value of a preset into a change time; anything else is 0. */
export function parseChangeTimeMs(value: string): ChangeTimeMs {
  return parseStored(value) ?? 0;
}

/** Whether a segmented-control value names a preset (not the custom choice). */
export function isChangeTimeMs(value: string): boolean {
  const parsed = parseStored(value);
  return parsed !== undefined && isPresetChangeTime(parsed);
}

/** The whole minutes of a change time. */
export function changeTimeMinutes(value: ChangeTimeMs): number {
  return Math.floor(value / 60_000);
}

/** The seconds of a change time after its whole minutes. */
export function changeTimeSeconds(value: ChangeTimeMs): number {
  return Math.round((value % 60_000) / 1000);
}

/**
 * Builds a change time from minutes and seconds, or `undefined` when the result is not a valid
 * change time (seconds off the 5 s grid, above 60:00, negative, not whole).
 */
export function changeTimeFrom(minutes: number, seconds: number): ChangeTimeMs | undefined {
  const parsed = ChangeTimeSchema.safeParse(minutes * 60_000 + seconds * 1000);
  return parsed.success ? parsed.data : undefined;
}
