import { setup } from "xstate";

import { machineTypes } from "./machine-types.js";

/**
 * The typed XState setup the action modules build their actions from. The
 * machine itself is made from {@link machineSetup} in `machine-setup.ts`,
 * which adds the actions, guards and delays.
 */
export const base = setup({ types: machineTypes() });
