import type { DeviceId } from "@openresus/protocol";

/**
 * Battery select levels of the panel "Monitor" (DV-04). Kinds are not offered
 * (OQ-279).
 */
export type BatterySelectLevel = "absent" | 100 | 84 | 50 | 20 | 5 | 0;

/** Listed levels in select order. */
export const BATTERY_LEVEL_OPTIONS: readonly BatterySelectLevel[] = [
  "absent",
  100,
  84,
  50,
  20,
  5,
  0,
];

/**
 * Whether the level texts of a model carry hint words ("20 % · low", "5 % · almost empty"). They
 * describe the MonitorL15 warnings; the other models show plain percentages (CC-05, C3-PWR-045);
 * MonitorB8 and MonitorG1 have no batteries, so they show none (PR-11); MonitorD3 shows plain
 * percentages. The record does not compile without an entry for each device model.
 */
const LEVEL_HINTS: Readonly<Record<DeviceId, boolean>> = {
  "monitor-l15": true,
  "monitor-c3": false,
  "monitor-b8": false,
  "monitor-d3": false,
  "monitor-g1": false,
};

/**
 * Whether the battery level texts of a model carry hint words.
 *
 * @param deviceId - The device model id; an unknown model gets the hints.
 */
export function hasBatteryLevelHints(deviceId: string | undefined): boolean {
  return new Map<string, boolean>(Object.entries(LEVEL_HINTS)).get(deviceId ?? "") ?? true;
}

/** Select value for a conditions battery, or empty when unset / not listed. */
export function batteryOptionOf(level: number | "absent" | undefined): string {
  if (level === undefined) {
    return "";
  }
  return BATTERY_LEVEL_OPTIONS.some((option) => option === level) ? String(level) : "";
}

/** Parses a select value into a battery level. */
export function parseBatteryLevel(value: string): BatterySelectLevel | undefined {
  if (value === "absent") {
    return "absent";
  }
  if (value === "") {
    return undefined;
  }
  const number = Number(value);
  return BATTERY_LEVEL_OPTIONS.find((option) => option === number);
}
