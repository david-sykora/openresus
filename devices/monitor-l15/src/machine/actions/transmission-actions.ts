import { assertEvent } from "xstate";

import { base } from "../base-setup.js";
import { DEFAULT_MESSAGE_MS, TRANSMIT_PERCENT_MS, TRANSMIT_PERCENT_STEP } from "../constants.js";
import { sessionTimeOf } from "../session-time.js";
import { transmitReportIn, transmitSiteIn } from "../transmission-context.js";

import type { MachineContext } from "../context.js";
import type { ActiveTransmission, TransmissionContext } from "../transmission-context.js";

/** The ID of the delayed event that redraws the progress (TX10). */
export const TRANSMIT_PERCENT_TIMER_ID = "txPercent";

/** The part of the context the actions of the transmission region change. */
interface TransmissionPatch {
  readonly transmission: TransmissionContext;
}

/** The context patch that gives the context another transmission context. */
function withTransmission(
  context: MachineContext,
  patch: Partial<TransmissionContext>,
): TransmissionPatch {
  return { transmission: { ...context.transmission, ...patch } };
}

/** The running transmission; every state that uses it has one. */
function activeOf(context: MachineContext): ActiveTransmission | undefined {
  return context.transmission.active;
}

/** Actions of the transmission region (TX01 to TX11). */
export const transmissionActions = {
  /** TX03: the `Send` row starts the report and site that the menu shows (or the defaults of the profile). */
  beginSend: base.assign(({ context }) => {
    const site = transmitSiteIn(context.setup, context.transmission.site);
    return withTransmission(context, {
      active:
        site === undefined
          ? undefined
          : {
              report: transmitReportIn(context.setup, context.transmission.report),
              site,
              percent: 0,
            },
    });
  }),

  /** TX03: a transmission starts with the report and site of the event (automatic transmission). */
  beginStart: base.assign(({ context, event }) => {
    assertEvent(event, "tx.start");
    return withTransmission(context, {
      active: { report: event.report, site: event.site, percent: 0 },
    });
  }),

  /** TX02, L15-REP-023: the profile has no site. */
  showNoSites: base.raise({
    type: "msg.add",
    key: "noSitesDefined",
    durationMs: DEFAULT_MESSAGE_MS,
  }),

  /** TX11: the `Report` row of the menu chose a report for the next `Send`. */
  chooseReport: base.assign(({ context, event }) => {
    assertEvent(event, "ui.transmitReport");
    return withTransmission(context, { report: event.report });
  }),

  /** TX11: the `Site` row of the menu chose a site for the next `Send`. */
  chooseSite: base.assign(({ context, event }) => {
    assertEvent(event, "ui.transmitSite");
    return withTransmission(context, { site: event.site });
  }),

  /** Entry of `connecting` (TX05): `Connecting to <site>` (L15-REP-021). */
  showConnecting: base.enqueueActions(({ context, enqueue }) => {
    enqueue.raise({
      type: "msg.add",
      key: "connectingTo",
      params: { site: activeOf(context)?.site ?? "" },
    });
  }),

  /** Entry of `transmitting` (TX06): `Transmitting to <site>` with `0% Transmitted`, redrawn every second (TX10, OQ-194). */
  showTransmitting: base.enqueueActions(({ context, enqueue }) => {
    const site = activeOf(context)?.site ?? "";
    enqueue.assign(
      withTransmission(context, {
        active:
          context.transmission.active === undefined
            ? undefined
            : { ...context.transmission.active, percent: 0 },
      }),
    );
    enqueue.raise({ type: "msg.add", key: "transmittingTo", params: { site } });
    enqueue.raise({ type: "msg.add", key: "transmittedPercent", params: { percent: 0 } });
    enqueue.raise(
      { type: "timer.tx.percent" },
      { id: TRANSMIT_PERCENT_TIMER_ID, delay: TRANSMIT_PERCENT_MS },
    );
  }),

  /** TX10: the progress grows by 20 percent and the next redraw is due while the transmission goes on. */
  tickPercent: base.enqueueActions(({ context, enqueue }) => {
    const { active } = context.transmission;
    if (active === undefined) {
      return;
    }
    const percent = active.percent + TRANSMIT_PERCENT_STEP;
    enqueue.assign(withTransmission(context, { active: { ...active, percent } }));
    enqueue.raise({ type: "msg.add", key: "transmittedPercent", params: { percent } });
    if (percent + TRANSMIT_PERCENT_STEP < 100) {
      enqueue.raise(
        { type: "timer.tx.percent" },
        { id: TRANSMIT_PERCENT_TIMER_ID, delay: TRANSMIT_PERCENT_MS },
      );
    }
  }),

  /** Exit of `transmitting`: the progress texts go and the redraw stops. */
  clearTransmitting: base.enqueueActions(({ enqueue }) => {
    enqueue.cancel(TRANSMIT_PERCENT_TIMER_ID);
    enqueue.raise({ type: "msg.remove", key: "transmittingTo" });
    enqueue.raise({ type: "msg.remove", key: "transmittedPercent" });
  }),

  /** TX07, L15-REP-021, L15-REP-024: completed; the report goes to the server and the log gets a line. */
  completeTransmission: base.enqueueActions(({ context, enqueue }) => {
    const { active } = context.transmission;
    if (active !== undefined) {
      enqueue.emit({
        type: "sendAction",
        action: {
          type: "reportTransmitted",
          reportKind: active.report,
          site: active.site,
          at: sessionTimeOf(context.clock),
        },
      });
    }
    enqueue.emit({ type: "logEvent", text: "Transmission complete", atMs: context.clock.now() });
    enqueue.raise({
      type: "msg.add",
      key: "transmissionCompleted",
      durationMs: DEFAULT_MESSAGE_MS,
    });
  }),

  /** TX09, L15-REP-022, L15-REP-024: cancelled with `Cancel...`. */
  cancelTransmission: base.enqueueActions(({ context, enqueue }) => {
    enqueue.emit({ type: "logEvent", text: "Transmission cancelled", atMs: context.clock.now() });
    enqueue.raise({
      type: "msg.add",
      key: "transmissionCancelled",
      durationMs: DEFAULT_MESSAGE_MS,
    });
  }),

  /** Entry of `idle`: no transmission runs. */
  clearActive: base.assign(({ context }) => withTransmission(context, { active: undefined })),

  /** TOP11, TOP12: a power off ends a transmission and forgets the choices of the menu. */
  clearTransmissionAtPowerOff: base.assign({
    transmission: { report: undefined, site: undefined, active: undefined },
  }),
};
