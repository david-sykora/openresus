import { createActor } from "xstate";

import { createFakeClock } from "@openresus/device-sdk";
import type { FakeClock } from "@openresus/device-sdk";
import type { DeviceAction } from "@openresus/protocol";

import { monitorG1Machine } from "./machine/index.js";

/** A started machine, its fake clock and the actions it sent. */
export interface StartedMachine {
  readonly actor: ReturnType<typeof createActor<typeof monitorG1Machine>>;
  readonly actions: DeviceAction[];
  readonly clock: FakeClock;
}

/**
 * Starts a machine with a fake clock.
 *
 * @param startMs - The session time of the clock at the start.
 * @returns The running machine, the clock that drives it and the list of the actions it sends.
 */
export function startMachine(startMs = 0): StartedMachine {
  const clock = createFakeClock(startMs);
  const actions: DeviceAction[] = [];
  const actor = createActor(monitorG1Machine, {
    clock,
    input: { clock, sendAction: (action) => actions.push(action) },
  });
  actor.start();
  return { actor, actions, clock };
}
