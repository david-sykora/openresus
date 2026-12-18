import type { MonitorD3Mode } from "@openresus/protocol";

import { enteringMode, leavingMode } from "../monitoring/ecg-settings.js";
import { aedEntered, aedLeft } from "../nibp/nibp-commands.js";
import { storeChange } from "./actions/monitoring-actions.js";
import { base } from "./base-setup.js";
import { nibpInputOfContext, nibpStepOf, storeNibp } from "./nibp-store.js";

/**
 * The entry action of a mode (KN10, D3-CTL-066): the mode is noted and the ECG1 choice follows the
 * rules of D3-ECG-009 (EC03, EC04): Manual Defib sets `Pads`, Pacer lead II, AED `Pads`; Monitor
 * keeps the choice. The channel starts a relearn with an HR hold when the choice changes. Entering
 * AED mode stops a running NIBP measurement, pauses the series and ends STAT (NB17, D3-NBP-052).
 */
function enter(mode: MonitorD3Mode): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    const { traineeSettings: trainee } = context;
    const ecg = enteringMode(trainee.ecg, mode);
    storeChange(enqueue, context, {
      mode,
      traineeSettings: ecg === trainee.ecg ? trainee : { ...trainee, ecg },
    });
    // AP02, AP03, AP07, AP09 to AP11, AP13, AP16: entering a mode (D3-PAC-006).
    enqueue({ type: "applyAlarmTrigger", params: { trigger: `mode.${mode}` } });
    if (mode === "aed") {
      const nowMs = context.clock.now();
      const step = aedEntered(nibpStepOf(context), nibpInputOfContext(context), nowMs);
      storeNibp(enqueue, context, step, nowMs);
    }
  });
}

/**
 * The exit action of a mode: leaving Pacer and AED restores the ECG1 choice in force before the
 * entry (D3-ECG-009); leaving AED mode lets the NIBP series continue (NB18, D3-NBP-052).
 */
function leave(mode: MonitorD3Mode): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    const { traineeSettings: trainee } = context;
    const ecg = leavingMode(trainee.ecg, mode);
    if (ecg !== trainee.ecg) {
      storeChange(enqueue, context, { traineeSettings: { ...trainee, ecg } });
    }
    if (mode === "aed") {
      const nowMs = context.clock.now();
      const step = aedLeft(nibpStepOf(context), nibpInputOfContext(context), nowMs);
      storeNibp(enqueue, context, step, nowMs);
    }
  });
}

/**
 * The named entry and exit actions of the four modes (KN10, D3-CTL-066). They carry the ECG1 rules;
 * the other actions of a mode stand after these slots in the lists of `monitor-d3-machine.ts`, and
 * a test can replace one with `machine.provide` to see the order.
 */
export const modeActions = {
  "mode.enter.monitor": enter("monitor"),
  "mode.exit.monitor": leave("monitor"),
  "mode.enter.manual": enter("manual"),
  "mode.exit.manual": leave("manual"),
  "mode.enter.pacer": enter("pacer"),
  "mode.exit.pacer": leave("pacer"),
  "mode.enter.aed": enter("aed"),
  "mode.exit.aed": leave("aed"),
};
