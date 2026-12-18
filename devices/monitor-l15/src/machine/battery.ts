import type { MonitorL15Battery } from "@openresus/protocol";

import {
  BATTERY_FULL_PERCENT,
  BATTERY_LOW_MAX_PERCENT,
  BATTERY_REPLACE_BELOW_PERCENT,
  MILLISECONDS_PER_MINUTE,
} from "./constants.js";

/** Number of a battery well. */
export type WellNumber = 1 | 2;

/** What the instructor sets in a well: a charge in percent, an unrecognised or faulty battery, or nothing. */
export type BatteryLevel = number | "unrecognised" | "faulty" | "absent";

/** The content of both battery wells. */
export interface Wells {
  readonly well1: MonitorL15Battery;
  readonly well2: MonitorL15Battery;
}

/** Level class of the battery in use (L15-PWR-021). */
export type LevelKind = "ok" | "low" | "veryLow";

/** The level class and the well it belongs to (`undefined` when no battery is in use). */
export interface LevelStatus {
  readonly kind: LevelKind;
  readonly well: WellNumber | undefined;
}

/** What the batteries do while on auxiliary power (L15-PWR-023, L15-PWR-025). */
export interface ChargeStatus {
  /** `failed` when a battery cannot charge, else `charging`, `full` or `none`. */
  readonly kind: "none" | "charging" | "full" | "failed";
  /** The wells that cannot charge; empty unless `kind` is `failed`. */
  readonly failedWells: readonly WellNumber[];
}

interface Candidate {
  readonly well: WellNumber;
  readonly battery: MonitorL15Battery;
}

const WELL_NUMBERS: readonly WellNumber[] = [1, 2];

/**
 * Turns the level the instructor sets into the content of a well.
 *
 * @param level - A charge in percent (kept within 0 to 100), or a kind of content.
 * @returns The content of the well.
 */
export function batteryFromLevel(level: BatteryLevel): MonitorL15Battery {
  if (typeof level === "number") {
    const percent = Number.isNaN(level) ? 0 : Math.min(BATTERY_FULL_PERCENT, Math.max(0, level));
    return { kind: "charged", chargePercent: percent };
  }
  return { kind: level };
}

/**
 * Reads one well.
 *
 * @param wells - Both wells.
 * @param well - The well number.
 * @returns The content of the well.
 */
export function batteryOf(wells: Wells, well: WellNumber): MonitorL15Battery {
  return well === 1 ? wells.well1 : wells.well2;
}

/**
 * Replaces the content of one well.
 *
 * @param wells - Both wells.
 * @param well - The well number.
 * @param battery - The new content.
 * @returns New wells with the other well unchanged.
 */
export function withBattery(wells: Wells, well: WellNumber, battery: MonitorL15Battery): Wells {
  return well === 1 ? { ...wells, well1: battery } : { ...wells, well2: battery };
}

function candidates(wells: Wells): readonly Candidate[] {
  return WELL_NUMBERS.map((well) => ({ well, battery: batteryOf(wells, well) }));
}

/** A battery can power the device: it holds charge or is unrecognised (L15-PWR-025). */
function isUsable(battery: MonitorL15Battery): boolean {
  return (
    battery.kind === "unrecognised" || (battery.kind === "charged" && battery.chargePercent > 0)
  );
}

/** A battery has adequate charge: at least 5 % or unrecognised, so it raises no low-battery messages. */
function isAdequate(battery: MonitorL15Battery): boolean {
  return (
    battery.kind === "unrecognised" ||
    (battery.kind === "charged" && battery.chargePercent >= BATTERY_REPLACE_BELOW_PERCENT)
  );
}

/** Order of use: lower charge first, an unrecognised battery last, the lower well on a tie (OQ-219). */
function useRank(battery: MonitorL15Battery): number {
  return battery.kind === "charged" ? battery.chargePercent : Number.POSITIVE_INFINITY;
}

function compareUse(first: Candidate, second: Candidate): number {
  const byCharge = useRank(first.battery) - useRank(second.battery);
  if (byCharge === 0) {
    return first.well - second.well;
  }
  return byCharge < 0 ? -1 : 1;
}

/**
 * Chooses the battery to use (PW01, L15-PWR-020): the lower-charged of the
 * batteries that can power the device; an unrecognised battery comes last and
 * the lower well wins a tie (OQ-219). The machine calls this when a well is set
 * and keeps the result until the next time (the switch of PW04 is separate).
 *
 * @param wells - Both wells.
 * @returns The well to use, or `undefined` when no battery can power the device.
 */
export function selectInUse(wells: Wells): WellNumber | undefined {
  const usable = candidates(wells).filter((candidate) => isUsable(candidate.battery));
  return usable.toSorted(compareUse)[0]?.well;
}

/**
 * Finds the battery to switch to when the battery in use must be replaced (PW04, L15-PWR-020).
 *
 * @param wells - Both wells.
 * @param inUse - The battery in use.
 * @returns The other well when the battery in use is below the replace level and the
 * other one has adequate charge, or when the battery in use cannot power the device
 * any more and the other one can; otherwise `undefined`.
 */
export function fallbackWell(wells: Wells, inUse: WellNumber | undefined): WellNumber | undefined {
  if (inUse === undefined) {
    return undefined;
  }
  const other: WellNumber = inUse === 1 ? 2 : 1;
  const current = batteryOf(wells, inUse);
  const next = batteryOf(wells, other);
  if (isAdequate(current) || !isUsable(next)) {
    return undefined;
  }
  return isAdequate(next) || !isUsable(current) ? other : undefined;
}

/**
 * Tells whether any battery can still power the device.
 *
 * @param wells - Both wells.
 * @returns `true` when a well holds charge above 0 % or an unrecognised battery.
 */
export function hasUsableCapacity(wells: Wells): boolean {
  return candidates(wells).some((candidate) => isUsable(candidate.battery));
}

/**
 * Tells whether every battery that can power the device is below the replace level.
 *
 * @param wells - Both wells.
 * @returns `true` when at least one battery is usable and none has adequate charge (OQ-221).
 */
export function bothBelowReplace(wells: Wells): boolean {
  const usable = candidates(wells).filter((candidate) => isUsable(candidate.battery));
  return usable.length > 0 && !usable.some((candidate) => isAdequate(candidate.battery));
}

/**
 * Classifies the battery in use (L15-PWR-021).
 *
 * @param wells - Both wells.
 * @param auxConnected - Whether auxiliary power is connected.
 * @param well - The battery in use.
 * @returns `low` for 5 to 15 % inclusive, `veryLow` below 5 %, else `ok`. On
 * auxiliary power, with an unrecognised battery in use or with no battery in
 * use there are no low-battery messages, so `ok` (L15-PWR-023, L15-PWR-025).
 */
export function levelStatus(
  wells: Wells,
  auxConnected: boolean,
  well: WellNumber | undefined,
): LevelStatus {
  const battery = well === undefined ? undefined : batteryOf(wells, well);
  if (auxConnected || battery?.kind !== "charged") {
    return { kind: "ok", well };
  }
  if (battery.chargePercent > BATTERY_LOW_MAX_PERCENT) {
    return { kind: "ok", well };
  }
  const kind = battery.chargePercent >= BATTERY_REPLACE_BELOW_PERCENT ? "low" : "veryLow";
  return { kind, well };
}

/**
 * Classifies what the batteries do on auxiliary power (L15-PWR-023, L15-PWR-025, OQ-220).
 *
 * @param wells - Both wells.
 * @param auxConnected - Whether auxiliary power is connected.
 * @returns `failed` with the faulty wells; else `charging` while an installed
 * battery is below 100 %, `full` when all installed batteries are at 100 %,
 * and `none` without auxiliary power or without an installed battery.
 */
export function chargeStatus(wells: Wells, auxConnected: boolean): ChargeStatus {
  if (!auxConnected) {
    return { kind: "none", failedWells: [] };
  }
  const failed = candidates(wells)
    .filter((candidate) => candidate.battery.kind === "faulty")
    .map((candidate) => candidate.well);
  if (failed.length > 0) {
    return { kind: "failed", failedWells: failed };
  }
  const installed = candidates(wells).flatMap((candidate) =>
    candidate.battery.kind === "charged" ? [candidate.battery.chargePercent] : [],
  );
  if (installed.length === 0) {
    return { kind: "none", failedWells: [] };
  }
  const charging = installed.some((percent) => percent < BATTERY_FULL_PERCENT);
  return { kind: charging ? "charging" : "full", failedWells: [] };
}

/**
 * Names the charging failure, to tell when the message must change.
 *
 * @param failed - The faulty wells.
 * @returns `both`, or the number of the single faulty well.
 */
export function failureKey(failed: readonly WellNumber[]): "1" | "2" | "both" {
  if (failed.length > 1) {
    return "both";
  }
  return failed[0] === 2 ? "2" : "1";
}

/**
 * Lowers the charge of the battery in use by the drain of the elapsed time (L15-PWR-024).
 *
 * @param wells - Both wells.
 * @param inUse - The battery in use.
 * @param percentPerMinute - Drain rate in percent per minute.
 * @param elapsedMs - Elapsed clock time in milliseconds.
 * @returns New wells; the charge does not go below 0 %. Unchanged when the rate
 * is 0, no battery is in use or an unrecognised battery is in use.
 */
export function drainWells(
  wells: Wells,
  inUse: WellNumber | undefined,
  percentPerMinute: number,
  elapsedMs: number,
): Wells {
  const well = inUse;
  const battery = well === undefined ? undefined : batteryOf(wells, well);
  if (well === undefined || battery?.kind !== "charged" || percentPerMinute <= 0) {
    return wells;
  }
  const drained = (percentPerMinute * elapsedMs) / MILLISECONDS_PER_MINUTE;
  const chargePercent = Math.max(0, battery.chargePercent - drained);
  return withBattery(wells, well, { kind: "charged", chargePercent });
}
