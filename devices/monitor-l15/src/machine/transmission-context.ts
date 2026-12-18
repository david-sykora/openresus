import type { TransmitReport } from "../menus/index.js";
import type { SetupProfile } from "../setup-profile.js";

/** A transmission that is running (13-statechart, region `transmission`, context). */
export interface ActiveTransmission {
  /** The report that is being sent. */
  readonly report: TransmitReport;
  /** The name of the site it is sent to. */
  readonly site: string;
  /** The progress shown while `transmitting`, 0 to 80 percent in steps of 20 (OQ-194). */
  readonly percent: number;
}

/** What the transmission region remembers. */
export interface TransmissionContext {
  /** The report the `Report` row of the `Transmit` menu chose; `undefined` for the default of the setup profile. */
  readonly report: TransmitReport | undefined;
  /** The site the `Site` row chose; `undefined` for the default site of the setup profile. */
  readonly site: string | undefined;
  /** The transmission that runs; `undefined` while `idle`. */
  readonly active: ActiveTransmission | undefined;
}

/** The context of a device that has not transmitted. */
export const INITIAL_TRANSMISSION: TransmissionContext = {
  report: undefined,
  site: undefined,
  active: undefined,
};

/**
 * The report the next `Send` sends: the choice of the menu, else the default of the setup profile
 * (L15-REP-020).
 *
 * @param setup - The setup profile in force.
 * @param chosen - The choice of the menu; `undefined` for none.
 * @returns The report.
 */
export function transmitReportIn(
  setup: SetupProfile,
  chosen: TransmitReport | undefined,
): TransmitReport {
  return chosen ?? setup.transmission.defaultReport;
}

/**
 * The site the next `Send` sends to: the choice of the menu if the profile still has the site, else
 * the default site, else the first site (L15-REP-020).
 *
 * @param setup - The setup profile in force.
 * @param chosen - The choice of the menu; `undefined` for none.
 * @returns The site; `undefined` when the profile has no site (L15-REP-023).
 */
export function transmitSiteIn(
  setup: SetupProfile,
  chosen: string | undefined,
): string | undefined {
  const { sites, defaultSite } = setup.transmission;
  if (chosen !== undefined && sites.includes(chosen)) {
    return chosen;
  }
  return defaultSite ?? sites.at(0);
}
