import { or, stateIn } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** The pacing dialog shows (`pacer.on.view.dialog`, PC31). */
export const pacingDialogOpen = stateIn({ on: { pacer: { on: { view: "dialog" } } } });

/** `raise:ui.open notImplemented` of EV01, PR01 and PR05 (SC-174); the `ui.open` row of the `ui` region opens it (UI09). */
const opensPanel = {
  actions: machineSetup.raise({ type: "ui.open", id: "notImplemented" }),
} as const;

/** The dialogs of the Manual access (`aed.manualConfirm`, `aed.manualPasscode`) take no key but the dial. */
const noEffectInManualAccess = { guard: "dialogOpen" } as const;

/**
 * EVENT, EVENT SUMMARY and PRINT open the `Not Implemented` panel in every powered-on state except
 * the dialogs of the Manual access (EV01, PR05, PR01; L15-OPT-008); an open menu gives way to it
 * (UI09). The features behind the keys are in the backlog. While the pacing dialog is
 * open PRINT has no effect and the dialog stays open (PC31); the other keys close the dialog in the
 * `pacer` region (OQ-334). TRANSMIT is not in this list: it opens the `Transmit` menu (TX01,
 * `transmitKey`).
 */
export const notImplementedKeys = {
  "press.event": [noEffectInManualAccess, opensPanel],
  "press.eventSummary": [noEffectInManualAccess, opensPanel],
  "press.print": [{ guard: or(["dialogOpen", pacingDialogOpen]) }, opensPanel],
} as const;

/**
 * TX01, L15-REP-020: TRANSMIT opens the `Transmit` menu (SC-160) in every powered-on state except the
 * dialogs of the Manual access, also while a transmission runs; an open menu gives way to it (UI09).
 * The pacing dialog closes in the `pacer` region (OQ-334) and a 12-lead stops in the `acquisition`
 * region, as before (`twelve-lead-stop-rows.ts`).
 */
export const transmitKey = {
  "press.transmit": [
    noEffectInManualAccess,
    { actions: machineSetup.raise({ type: "ui.open", id: "transmit" }) },
  ],
} as const;
