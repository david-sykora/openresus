import { z } from "zod";

import type { WallClock } from "@openresus/kernel";

import type { KeyValueStore } from "../app-services.js";

/** Storage key of the replay choice. Local storage: a refusal lasts across visits. */
export const REPLAY_CONSENT_KEY = "openresus.analytics.replayConsent.v1";

/** How long a stored choice lasts: 365 days in milliseconds (AR-03). */
export const REPLAY_CONSENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * What is stored about the recording of the screen. `denied` is the refusal of the About switch;
 * `granted` is written by a storage that cannot remove the refusal and counts as on.
 */
export type ReplayChoice = "granted" | "denied";

const StoredChoiceSchema = z.strictObject({
  choice: z.enum(["granted", "denied"]),
  atMs: z.number().int().nonnegative(),
});

/**
 * The stored choice, when there is a valid one that has not expired (AR-03). Whatever is in the
 * storage is validated; a value that is not valid, a storage that cannot be read and a choice
 * from the future (a clock that went back) all count as no choice, which means recording is on.
 *
 * @param store - The browser's local storage.
 * @param wallClock - Real time, to find the age of the choice.
 */
export function readReplayChoice(
  store: KeyValueStore,
  wallClock: WallClock,
): ReplayChoice | undefined {
  let raw: string | null;
  let parsed: unknown;
  try {
    raw = store.getItem(REPLAY_CONSENT_KEY);
    parsed = raw === null ? undefined : JSON.parse(raw);
  } catch {
    // The storage is blocked or holds text that is not JSON: there is no choice to honour.
    return undefined;
  }
  const stored = StoredChoiceSchema.safeParse(parsed);
  if (!stored.success) {
    return undefined;
  }
  const ageMs = wallClock.nowEpochMs() - stored.data.atMs;
  return ageMs >= 0 && ageMs < REPLAY_CONSENT_MAX_AGE_MS ? stored.data.choice : undefined;
}

/**
 * Stores the choice with the time it was made. Nothing is written before the visitor uses the switch.
 *
 * @param store - The browser's local storage.
 * @param wallClock - Real time.
 * @param choice - What the visitor chose.
 * @returns Whether the choice was stored; a blocked storage keeps it for this page only.
 */
export function writeReplayChoice(
  store: KeyValueStore,
  wallClock: WallClock,
  choice: ReplayChoice,
): boolean {
  try {
    store.setItem(REPLAY_CONSENT_KEY, JSON.stringify({ choice, atMs: wallClock.nowEpochMs() }));
    return true;
  } catch {
    // The storage is full or blocked: the choice holds for this page only.
    return false;
  }
}

/**
 * Removes the stored refusal, which is what switching recording on again does (AR-03). A store that
 * cannot delete gets a `granted` instead, which reads as on.
 *
 * @param store - The browser's local storage.
 * @param wallClock - Real time, for the fallback.
 * @returns Whether the refusal is gone from the storage; a blocked storage keeps nothing.
 */
export function clearReplayChoice(store: KeyValueStore, wallClock: WallClock): boolean {
  if (store.removeItem === undefined) {
    return writeReplayChoice(store, wallClock, "granted");
  }
  try {
    store.removeItem(REPLAY_CONSENT_KEY);
    return true;
  } catch {
    // The storage is blocked: nothing was stored, so there is nothing to remove.
    return false;
  }
}
