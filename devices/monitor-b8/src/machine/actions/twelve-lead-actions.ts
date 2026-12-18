import { assertEvent } from "xstate";

import { base } from "../base-setup.js";
import { CLOSED_PANEL, applyOutcome, panelOutcome } from "../panel-outcome.js";
import { closeTwelveLeadView, runTwelveLead } from "../twelve-lead-store.js";

import type { OpenedFrom } from "../../twelve-lead/twelve-lead-state.js";

/** The menu a `twelveLead.open` comes from: the ECG menu while it is open, `Procedures` otherwise (B8-L12-003, B8-L12-004). */
function openedFromOf(menu: string | undefined): OpenedFrom {
  return menu === "ecg" ? "ecgMenu" : "procedures";
}

/** The actions of the 12-lead view (10, "States", "Control matrix"). */
export const twelveLeadActions = {
  /**
   * B8-L12-003, B8-L12-004, B8-L12-005: the key `12 Lead Analysis` of the ECG menu or `12 Lead,`
   * `Analysis` of `Procedures` closes the menu it was released on (the waveform area takes its full
   * width, B8-SCR-033) and opens the view in the real-time state.
   */
  twelveLeadOpen: base.enqueueActions(({ context, enqueue }) => {
    if (context.panel !== undefined) {
      applyOutcome(panelOutcome(context, CLOSED_PANEL), enqueue);
    }
    runTwelveLead(enqueue, context, { kind: "open", from: openedFromOf(context.panel?.menu) });
  }),

  /** A key, a row or a field of the view or of its panels. */
  twelveLeadInput: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "twelveLead.input");
    runTwelveLead(enqueue, context, event.input);
  }),

  /** B8-L12-013: a new patient snapshot starts or ends the 10 s count of the lead set. */
  twelveLeadObserve: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.updated");
    runTwelveLead(enqueue, context, { kind: "leads" }, event.snapshot);
  }),

  /** B8-L12-013: the 10 s are over. */
  twelveLeadReady: base.enqueueActions(({ context, enqueue }) => {
    runTwelveLead(enqueue, context, { kind: "ready" });
  }),

  /** B8-L12-016: the analysis is over; the record, the report state and the open request follow. */
  twelveLeadAnalysisEnd: base.enqueueActions(({ context, enqueue }) => {
    runTwelveLead(enqueue, context, { kind: "analysisEnd" });
  }),

  /** B8-L12-019, B8-L12-026: `Home`, or a menu that replaces the view, closes it without a record. */
  closeTwelveLead: base.enqueueActions(({ context, enqueue }) => {
    closeTwelveLeadView(enqueue, context);
  }),
};
