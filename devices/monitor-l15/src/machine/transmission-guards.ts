import { TRANSMIT_ATTEMPT_MS, TRANSMIT_CONNECT_MS, TRANSMIT_SEND_MS } from "./constants.js";
import { transmitReportIn, transmitSiteIn } from "./transmission-context.js";

import type { MachineContext } from "./context.js";

/** The arguments of a guard of the machine that reads the context only. */
interface ContextArgs {
  readonly context: MachineContext;
}

/**
 * TX02, L15-REP-023: the profile has no site to send to.
 *
 * @param context - The machine context.
 * @returns Whether `Send` shows `No Sites Defined`.
 */
export function noSitesDefined(context: MachineContext): boolean {
  return transmitSiteIn(context.setup, context.transmission.site) === undefined;
}

/**
 * L15-REP-021, OQ-379: the 12-lead is the report and the patient record has no 12-lead, so there is
 * nothing to send (the menu does not let `Send` through; this keeps the machine safe on its own).
 *
 * @param context - The machine context.
 * @returns Whether a transmission of the chosen report cannot start.
 */
export function nothingToSend(context: MachineContext): boolean {
  return (
    transmitReportIn(context.setup, context.transmission.report) === "twelveLead" &&
    context.twelveLead.twelveLeadCount === 0
  );
}

/**
 * L15-SET-080: the automatic transmission of a finished 12-lead needs the setting on and a default
 * site.
 *
 * @param context - The machine context.
 * @returns Whether the 12-lead that just finished is sent at once.
 */
export function autoTransmits(context: MachineContext): boolean {
  return context.setup.twelveLead.autoTransmit && context.setup.transmission.defaultSite !== null;
}

/** The guards of the transmission region (13-statechart, "Timers"). */
export const transmissionGuards = {
  noSitesDefined: ({ context }: ContextArgs): boolean => noSitesDefined(context),
  nothingToSend: ({ context }: ContextArgs): boolean => nothingToSend(context),
};

/** The delays of the transmission region (13-statechart, "Timers"). */
export const transmissionDelays = {
  /** TX05: `Attempting to Transmit` lasts 2 s. */
  txAttempt: TRANSMIT_ATTEMPT_MS,
  /** TX06: `Connecting to <site>` lasts 3 s. */
  txConnect: TRANSMIT_CONNECT_MS,
  /** TX07: `Transmitting to <site>` lasts 5 s. */
  txSend: TRANSMIT_SEND_MS,
};
