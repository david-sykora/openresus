import { setup } from "xstate";

import { co2Actions } from "./actions/co2-actions.js";
import { ecgActions } from "./actions/ecg-actions.js";
import { ecg12Actions } from "./actions/ecg12-actions.js";
import { messageActions } from "./actions/message-actions.js";
import { metronomeActions } from "./actions/metronome-actions.js";
import { missionActions } from "./actions/mission-actions.js";
import { nibpActions } from "./actions/nibp-actions.js";
import { pacerActions } from "./actions/pacer-actions.js";
import { powerActions } from "./actions/power-actions.js";
import { promptActions } from "./actions/prompt-actions.js";
import { soundActions } from "./actions/sound-actions.js";
import { spo2Actions } from "./actions/spo2-actions.js";
import { syncActions } from "./actions/sync-actions.js";
import { therapyActions } from "./actions/therapy-actions.js";
import { uiFieldActions } from "./actions/ui-field-actions.js";
import { uiHoldActions } from "./actions/ui-hold-actions.js";
import { uiSoftkeyActions } from "./actions/ui-softkey-actions.js";
import { combinedGuards, machineGuards } from "./guards.js";
import { machineTypes } from "./machine-types.js";
import { monitoringGuards } from "./monitoring-guards.js";

/**
 * The typed XState setup of the MonitorC3 machine: the named actions of the action modules and the
 * named guards. The regions build their state configurations from it (`createStateConfig`), so a
 * misspelt action or guard name does not compile.
 */
export const machineSetup = setup({
  types: machineTypes(),
  actions: {
    ...powerActions,
    ...messageActions,
    ...promptActions,
    ...uiFieldActions,
    ...uiSoftkeyActions,
    ...uiHoldActions,
    ...soundActions,
    ...missionActions,
    ...ecgActions,
    ...spo2Actions,
    ...co2Actions,
    ...nibpActions,
    ...therapyActions,
    ...syncActions,
    ...metronomeActions,
    ...pacerActions,
    ...ecg12Actions,
  },
  guards: { ...machineGuards, ...combinedGuards, ...monitoringGuards },
});
