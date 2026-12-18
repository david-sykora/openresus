import { and, not, or, stateIn } from "xstate";

import { machineSetup } from "../machine-setup.js";
import { TWELVE_LEAD_MESSAGE_MS } from "../twelve-lead-constants.js";
import { pacingDialogOpen } from "./not-implemented-rows.js";

/** The ID of `acquisition.idle`, the target of every stop (AQ17). */
const IDLE = "#monitorL15.on.acquisition.idle";

/** AQ17: `12-Lead Stopped` for 3 s; the prompts close and the timers stop with the states that held them; no record. */
const stops = {
  target: IDLE,
  actions: machineSetup.raise({
    type: "msg.add",
    key: "twelveLeadStopped",
    durationMs: TWELVE_LEAD_MESSAGE_MS,
  }),
} as const;

/** AQ17, OQ-362: the ECG cable is no longer the 12-lead cable. */
export const stopsWhenCableLost = { guard: "cableNotTwelveLead", ...stops } as const;

/** The discharge display shows (SC-043, SC-047): no control acts (07-manual-therapy, 08-sync control matrices). */
export const dischargeShows = or([
  stateIn({ on: { therapy: { manual: "discharge" } } }),
  stateIn({ on: { therapy: { manual: "syncDischarge" } } }),
]);

/** No dialog of the Manual access and no discharge display: the keys 12-LEAD and ANALYZE act (OQ-373, OQ-374). */
export const noDialogNoDischarge = and([not("dialogOpen"), not(dischargeShows)]);

/**
 * AQ17, OQ-362, OQ-363, OQ-373, OQ-374: ANALYZE and PRINT stop a 12-lead that has not finished.
 * While a dialog of the Manual access is open both have no effect, so the 12-lead goes on (PR01,
 * TH052, TH053); the pacing dialog does the same for PRINT (PC31); ANALYZE has no effect during
 * the discharge display either (PRINT acts there as PR01 has it). The key then acts as usual in the other regions.
 */
export const stopKeys = {
  "press.analyze": { guard: noDialogNoDischarge, ...stops },
  "press.print": { guard: not(or(["dialogOpen", pacingDialogOpen])), ...stops },
} as const;

/** The pacer line shows: RATE and CURRENT open the pacing dialog and close an open menu (PC11). */
const pacerLineShows = stateIn({ on: { pacer: { on: { view: "line" } } } });

/**
 * CHARGE, ENERGY SELECT and PACER close an open menu in Manual mode (X16, M05) and, in advisory
 * monitoring with a Manual access that asks, open the confirmation or the passcode dialog
 * (TH052, TH053). With direct access or a refusing setting the key opens nothing and the 12-lead goes on.
 */
const closesMenuOrOpensDialog = {
  guard: or([
    "manualMode",
    and([not("dialogOpen"), or(["manualAccessConfirm", "manualAccessPasscode"])]),
  ]),
  ...stops,
} as const;

/** RATE and CURRENT with the pacer line showing open the pacing dialog (PC11, X16): the 12-lead stops, no prompt opens over the dialog. */
const opensPacingDialog = { guard: pacerLineShows, ...stops } as const;

/**
 * AQ17, X16, OQ-362: during the prompts (and the second before the age prompt opens) every key that
 * opens another menu, panel or dialog, or closes the open menu, stops the 12-lead as well: HOME
 * SCREEN, OPTIONS, EVENT, EVENT SUMMARY, TRANSMIT, CPR, LEAD, SIZE; CHARGE, ENERGY SELECT and PACER in
 * Manual mode or when they open a dialog of the Manual access; RATE and CURRENT on the pacer line.
 */
export const promptStopKeys = {
  ...stopKeys,
  "press.home": stops,
  "press.options": stops,
  "press.event": stops,
  "press.eventSummary": stops,
  "press.transmit": stops,
  "press.cpr": stops,
  "press.lead": stops,
  "press.size": stops,
  "press.charge": closesMenuOrOpensDialog,
  "press.energyUp": closesMenuOrOpensDialog,
  "press.energyDown": closesMenuOrOpensDialog,
  "press.pacer": closesMenuOrOpensDialog,
  "press.rateUp": opensPacingDialog,
  "press.rateDown": opensPacingDialog,
  "press.currentUp": opensPacingDialog,
  "press.currentDown": opensPacingDialog,
} as const;
