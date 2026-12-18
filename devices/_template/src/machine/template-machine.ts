import { setup } from "xstate";

import { machineTypes } from "./machine-types.js";

import type { SnapshotFrom } from "xstate";

/**
 * The statechart of the template device: two states, `off` and `on`, and one
 * event, `power.toggle`. All behaviour that decides what the device does lives
 * in a machine like this one; the view only renders its state and sends events.
 *
 * Create it with `createActor(templateMachine, { clock })`, where `clock` is the
 * injected session clock (this machine has no delays, but a real one does).
 */
export const templateMachine = setup({ types: machineTypes() }).createMachine({
  id: "template",
  initial: "off",
  states: {
    off: { on: { "power.toggle": "on" } },
    on: { on: { "power.toggle": "off" } },
  },
});

/** The state of the template machine. */
export type MachineSnapshot = SnapshotFrom<typeof templateMachine>;

/**
 * Whether the device is switched on.
 *
 * @param snapshot - The state of the machine.
 * @returns `true` in the `on` state.
 */
export function isPowered(snapshot: MachineSnapshot): boolean {
  return snapshot.matches("on");
}
