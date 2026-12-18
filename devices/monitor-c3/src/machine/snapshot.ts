import type { monitorC3Machine } from "./monitor-c3-machine.js";
import type { SnapshotFrom } from "xstate";

/** The state of the MonitorC3 machine: its state value and its context. */
export type MachineSnapshot = SnapshotFrom<typeof monitorC3Machine>;
