import type { NibpFailureKind } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { isMeasuring } from "../nibp/nibp-model.js";
import { nibpLastEnd } from "../nibp/nibp-signals.js";

import type { NibpState } from "../nibp/nibp-model.js";
import type { AlarmId } from "./alarm-catalogue.js";

/** The technical alarm of each failure kind of 04 (B8-ALM-073, OQ-1245, OQ-1358). */
const FAILURE_ALARMS: Readonly<Record<NibpFailureKind, AlarmId>> = {
  weakPulse: "checkNibp",
  motion: "checkNibp",
  timeOut: "checkNibp",
  overpressure: "nibpCuffOcclusion",
  airLeak: "nibpAirLeakageAlarm",
};

/**
 * The technical NIBP alarm that holds (B8-ALM-073, B8-ALM-203, OQ-1461): the measurement ended without a
 * result and no NIBP measurement has been started since. A failure of an instructor gives the alarm
 * of its kind, a pulseless snapshot `Check NIBP` (B8-NBP-030), a measurement ended because the cuff
 * is off `NIBP cuff loose` (B8-NBP-063, B8-NBP-064). A new measurement, also one that waits for the
 * venting to end, ends it; so does a switch-off, which makes the NIBP state fresh. A result or a
 * cancel gives none.
 *
 * @param state - The NIBP state.
 * @returns The alarm, or `undefined` for none.
 */
export function nibpTechnicalAlarmOf(state: NibpState): AlarmId | undefined {
  const end = nibpLastEnd(state);
  if (end === undefined || isMeasuring(state) || state.pending !== undefined) {
    return undefined;
  }
  switch (end.kind) {
    case "failed":
      return end.failure === undefined ? "checkNibp" : entryOf(FAILURE_ALARMS, end.failure);
    case "pulseless":
      return "checkNibp";
    case "cuffLoose":
      return "nibpCuffLooseAlarm";
    case "result":
    case "cancelled":
      return undefined;
  }
}
