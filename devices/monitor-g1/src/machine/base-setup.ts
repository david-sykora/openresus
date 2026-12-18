import { setup } from "xstate";

import { machineTypes } from "./machine-types.js";

/**
 * The typed XState setup that the action modules build their actions from. The machine itself is made
 * from the setup in `monitor-g1-machine.ts`, which adds all the actions, guards and delays by name,
 * so a misspelt name does not compile.
 */
export const base = setup({ types: machineTypes() });
