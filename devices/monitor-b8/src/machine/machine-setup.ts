import { setup } from "xstate";

import { alarmActions } from "./actions/alarm-actions.js";
import { inputActions } from "./actions/input-actions.js";
import { limitActions } from "./actions/limit-actions.js";
import { messageActions } from "./actions/message-actions.js";
import { monitoringActions } from "./actions/monitoring-actions.js";
import { nibpActions } from "./actions/nibp-actions.js";
import { panelActions } from "./actions/panel-actions.js";
import { powerActions } from "./actions/power-actions.js";
import { twelveLeadActions } from "./actions/twelve-lead-actions.js";
import { machineGuards } from "./guards.js";
import { machineTypes } from "./machine-types.js";

/**
 * The typed XState setup of the MonitorB8 machine: the named actions of the action modules and the
 * named guards. The state configuration is built from it, so a misspelt action or guard name does
 * not compile.
 */
export const machineSetup = setup({
  types: machineTypes(),
  actions: {
    ...alarmActions,
    ...powerActions,
    ...inputActions,
    ...limitActions,
    ...messageActions,
    ...monitoringActions,
    ...nibpActions,
    ...panelActions,
    ...twelveLeadActions,
  },
  guards: machineGuards,
});
