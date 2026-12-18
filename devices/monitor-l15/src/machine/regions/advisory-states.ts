import { not } from "xstate";

import { machineSetup } from "../machine-setup.js";
import { analyzeFromAdvisory } from "./analyze-entry.js";
import { manualAccessRequests } from "./manual-access-rows.js";

/**
 * The states of the advisory monitoring (13-statechart, `therapy.advisory`, TH006 to TH011;
 * 06-aed, "Advisory monitoring"): `Advisory Mode-Monitoring` stays in the message area, VF/VT
 * surveillance watches the rhythm and ANALYZE enters the AED protocol. LEAD switches channel 1
 * between `II` and `Paddles` in the ecg region (L15-AED-071).
 */
export const advisoryStates = machineSetup.createStateConfig({
  initial: "monitoring",
  entry: "enterAdvisory",
  exit: "leaveAdvisory",
  on: {
    /** TH012 to TH014 */
    "press.analyze": [{ guard: "dialogOpen" }, ...analyzeFromAdvisory],
    /** TH051 to TH054 */
    ...manualAccessRequests,
    /** TH115, L15-AED-076: SYNC has no effect. */
    "press.sync": {},
  },
  states: {
    /** `advisory.monitoring`: TH010 follows when the rhythm turns shockable, also when it already is on entry. */
    monitoring: {
      always: { guard: "surveillanceSeesShockable", target: "checkPatient" },
    },
    /** `advisory.checkPatient`: the prompt and the alert tone; TH011 removes the prompt when the rhythm is not shockable. */
    checkPatient: {
      entry: "showCheckPatient",
      exit: "hideCheckPatient",
      always: { guard: not("surveillanceSeesShockable"), target: "monitoring" },
    },
  },
});
