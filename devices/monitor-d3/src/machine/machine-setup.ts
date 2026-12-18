import { setup } from "xstate";

import { EVENT_MARK_MS } from "../messages/prompt-area.js";
import {
  BOOT_MS,
  CLOSING_MS,
  COUNTDOWN_STEP_MS,
  DEPLETED_OFF_MS,
  LAMP_PHASE_MS,
  NOTICE_MS,
} from "../power/timeline.js";
import { alarmActions } from "./actions/alarm-actions.js";
import { alarmStateActions } from "./actions/alarm-state-actions.js";
import { ecgActions } from "./actions/ecg-actions.js";
import { inputActions } from "./actions/input-actions.js";
import { measurementActions } from "./actions/measurement-actions.js";
import { monitoringActions } from "./actions/monitoring-actions.js";
import { nibpActions } from "./actions/nibp-actions.js";
import { pacerActions } from "./actions/pacer-actions.js";
import { powerActions } from "./actions/power-actions.js";
import { setupActions } from "./actions/setup-actions.js";
import { therapyActions } from "./actions/therapy-actions.js";
import { uiActions } from "./actions/ui-actions.js";
import { machineGuards } from "./guards.js";
import { machineTypes } from "./machine-types.js";
import { modeActions } from "./mode-actions.js";

/**
 * The typed XState setup of the MonitorD3 machine: the named actions of the action modules, the
 * named guards and the named timers of 03. The state configuration is built from it, so a misspelt
 * action, guard or timer name does not compile.
 */
export const machineSetup = setup({
  types: machineTypes(),
  actions: {
    ...powerActions,
    ...setupActions,
    ...inputActions,
    ...uiActions,
    ...modeActions,
    ...monitoringActions,
    ...measurementActions,
    ...nibpActions,
    ...ecgActions,
    ...alarmStateActions,
    ...alarmActions,
    ...therapyActions,
    ...pacerActions,
  },
  guards: machineGuards,
  delays: {
    "timer.boot": BOOT_MS,
    "timer.lamp": LAMP_PHASE_MS,
    "timer.countdown": COUNTDOWN_STEP_MS,
    "timer.closing": CLOSING_MS,
    "timer.depleted": DEPLETED_OFF_MS,
    "timer.notice": NOTICE_MS,
    "timer.eventMark": EVENT_MARK_MS,
  },
});
