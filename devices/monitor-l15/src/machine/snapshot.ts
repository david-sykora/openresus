import type { monitorL15Machine } from "./monitor-l15-machine.js";
import type { SnapshotFrom } from "xstate";

/** The state of the MonitorL15 machine: the state value and the context. */
export type MachineSnapshot = SnapshotFrom<typeof monitorL15Machine>;
