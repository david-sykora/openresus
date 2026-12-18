import type { TranslationKey } from "@openresus/i18n";

import type { FixedPriority, PriorityField } from "../alarm/alarm-catalogue.js";

/**
 * The rows of `Alarm Priorities` and the priorities each one allows (B8-ALM-167, B8-ALM-168,
 * B8-SET-212 to B8-SET-223, OQ-1248). The test of this module checks every row against the setup
 * profile schema, so the lists cannot drift from it.
 */

/** The groups of the page: the factory one lists the ECG alarms, the other the remaining ones (B8-ALM-167). */
export type PriorityGroup = "ecg" | "other";

/** The group that is selected when the panel opens (B8-ALM-167). */
export const FACTORY_PRIORITY_GROUP: PriorityGroup = "ecg";

/** One row of the list: the alarm, its group, its text and the priorities it allows. */
export interface PriorityRow {
  readonly field: PriorityField;
  readonly group: PriorityGroup;
  readonly labelKey: TranslationKey;
  /** The allowed priorities, highest first; the drop-down lists them in this order. */
  readonly allowed: readonly FixedPriority[];
}

const ALL: readonly FixedPriority[] = ["high", "medium", "low"];
const UPPER: readonly FixedPriority[] = ["high", "medium"];
const LOWER: readonly FixedPriority[] = ["medium", "low"];

/** The rows in the order of the list (B8-ALM-168). */
export const PRIORITY_ROWS: readonly PriorityRow[] = [
  { field: "tachy", group: "ecg", labelKey: "device.monitorB8.menu.priority.tachy", allowed: ALL },
  { field: "brady", group: "ecg", labelKey: "device.monitorB8.menu.priority.brady", allowed: ALL },
  {
    field: "leadsOff",
    group: "ecg",
    labelKey: "device.monitorB8.menu.priority.leadsOff",
    allowed: ALL,
  },
  { field: "vTach", group: "ecg", labelKey: "device.monitorB8.menu.priority.vTach", allowed: ALL },
  {
    field: "spo2High",
    group: "other",
    labelKey: "device.monitorB8.menu.priority.spo2High",
    allowed: UPPER,
  },
  {
    field: "spo2Low",
    group: "other",
    labelKey: "device.monitorB8.menu.priority.spo2Low",
    allowed: UPPER,
  },
  {
    field: "spo2ProbeOff",
    group: "other",
    labelKey: "device.monitorB8.menu.priority.spo2ProbeOff",
    allowed: LOWER,
  },
  { field: "nibp", group: "other", labelKey: "device.monitorB8.menu.priority.nibp", allowed: ALL },
  {
    field: "temperature",
    group: "other",
    labelKey: "device.monitorB8.menu.priority.temperature",
    allowed: ALL,
  },
  { field: "co2", group: "other", labelKey: "device.monitorB8.menu.priority.co2", allowed: UPPER },
  {
    field: "rrCo2",
    group: "other",
    labelKey: "device.monitorB8.menu.priority.rrCo2",
    allowed: UPPER,
  },
  {
    field: "apneaCo2",
    group: "other",
    labelKey: "device.monitorB8.menu.priority.apneaCo2",
    allowed: UPPER,
  },
];

/**
 * The rows of a group.
 *
 * @param group - The group.
 * @returns Its rows in the order of the list.
 */
export function rowsOfGroup(group: PriorityGroup): readonly PriorityRow[] {
  return PRIORITY_ROWS.filter((row) => row.group === group);
}
