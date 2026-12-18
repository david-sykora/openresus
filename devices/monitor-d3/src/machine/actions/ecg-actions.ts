import { nextGainOf, withNextLead } from "../../monitoring/ecg-settings.js";
import { base } from "../base-setup.js";
import { storeChange } from "./monitoring-actions.js";

/** The actions of the keys `lead` and `gain` (D3-CTL-030, D3-CTL-031, EC01, EC11). */
export const ecgActions = {
  /** EC01, D3-ECG-007: the next ECG1 choice at once; the channel starts a relearn with an HR hold when it changes. */
  leadKey: base.enqueueActions(({ context, enqueue }) => {
    const { traineeSettings: trainee, mode } = context;
    const ecg = withNextLead(trainee.ecg, mode);
    if (ecg !== trainee.ecg) {
      storeChange(enqueue, context, { traineeSettings: { ...trainee, ecg } });
    }
  }),

  /** EC11, D3-ECG-022: the next ECG1 gain at once, in every mode. */
  gainKey: base.enqueueActions(({ context, enqueue }) => {
    const { traineeSettings: trainee } = context;
    const gain1 = nextGainOf(trainee.ecg.gain1);
    storeChange(enqueue, context, {
      traineeSettings: { ...trainee, ecg: { ...trainee.ecg, gain1 } },
    });
  }),
};
