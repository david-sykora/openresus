import { machineSetup } from "../machine-setup.js";

/**
 * The region `sync` (SY20 to SY22, SY18): the stored sync mode of manual mode, the clock time of
 * the latest QRS for the indicator, and the sync menu that applies a mode. The state is the part
 * `sync` of the context and starts as `autoSync` at every switch-on (SY21). The mode keys change
 * nothing here: the stored mode survives them and applies again at the next entry of manual mode
 * (SY22).
 */
export const syncRegion = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "softkeyMenu.apply": { actions: "syncApply" },
        "patient.qrs": { actions: "syncQrs" },
      },
    },
  },
});
