import { monitorD3FactoryProfile } from "@openresus/protocol";

import { cprStep as buildCprStep, noShockDecisionStep } from "./aed-phases.js";

import type { AedState } from "./aed-model.js";

/** The CPR status state of the factory profile, started at 0. */
export function cprStep(): AedState {
  return buildCprStep(120, 0).aed;
}

/** The state `nsaMonitor` started at a time. */
export function nsaMonitorFixture(atMs: number): AedState {
  return noShockDecisionStep({ ...monitorD3FactoryProfile.aed, nsaAction: "monitor" }, 0, atMs).aed;
}
