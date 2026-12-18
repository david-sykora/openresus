import type { MonitorC3Mode } from "@openresus/protocol";

import { ROW_IDS } from "../monitoring/context-menus.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./machine-event.js";

/** The context and event a guard sees. */
interface GuardArgs {
  readonly context: MachineContext;
  readonly event: MachineEvent;
}

/** Whether a field is an ECG curve field: curve field 1, and curve field 2 except in the pacer view (C3-ECG-005). */
function isEcgField(field: string, mode: MonitorC3Mode): boolean {
  return field === "curve1" || (field === "curve2" && mode !== "pacer");
}

/** Whether a field belongs to the CO2 channel: curve field 4, the CO2 field and curve field 2 in the pacer view (C3-ECG-005). */
function isCo2Field(field: string, mode: MonitorC3Mode): boolean {
  return field === "curve4" || field === "parameter5" || (field === "curve2" && mode === "pacer");
}

/** The guards of the monitoring regions: which area owns the row that a context menu confirmed (MO12, MO13). */
export const monitoringGuards = {
  /** The confirmed row belongs to an ECG curve field (EC20, EC23). */
  ecgRowSelected: ({ context, event }: GuardArgs): boolean =>
    event.type === "menu.select" && isEcgField(event.field, context.mode),
  /** The pressed action row is the filter row of an ECG curve field (EC21, EC22). */
  ecgFilterPressed: ({ context, event }: GuardArgs): boolean =>
    event.type === "menu.action" &&
    event.rowId === ROW_IDS.filter &&
    isEcgField(event.field, context.mode),
  /** The confirmed row belongs to the pleth curve field (SP13). */
  plethRowSelected: ({ event }: GuardArgs): boolean =>
    event.type === "menu.select" && event.field === "curve3",
  /** The confirmed row belongs to the CO2 curve or the CO2 field (CO07, CO08). */
  co2RowSelected: ({ context, event }: GuardArgs): boolean =>
    event.type === "menu.select" && isCo2Field(event.field, context.mode),
};
