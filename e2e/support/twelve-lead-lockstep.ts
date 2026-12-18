import { expect } from "../fixtures/test.js";
import { pinDeviceClient } from "../pages/control-panel.page.js";
import { BOOT_MS as C3_BOOT_MS, MonitorC3Page } from "../pages/monitor-c3.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { SINUS_RATE_BPM } from "./monitor-c3-steps.js";
import {
  ECG12_ANALYSIS_ENDED_MS,
  openEcg12Preview,
  startWithDefaults,
} from "./twelve-lead-c3-steps.js";
import {
  ACQUIRE_MS,
  ANALYZE_MS,
  PROMPT_OPEN_MS,
  SETTLE_MS,
  attachSinusOnCable,
} from "./twelve-lead-steps.js";

import type { LoggedEntry } from "./instructor-connection.js";
import type { StartedSession } from "./monitor-c3-journey-steps.js";
import type { ServerControl } from "./server-control.js";
import type { BrowserContext, Page } from "@playwright/test";

/**
 * How far the clock of the page that is opened second reads behind the clock of the page opened
 * first, in page milliseconds. Both pages share the clock of their browser context, and each `open`
 * installs that clock again; the page opened second then measures its offset to session time with a
 * clock that reads 100 ms less, so its device time is 100 ms behind at the same page time.
 * Measured: with the MonitorL15 opened first the MonitorC3 window started 100 ms earlier (expected
 * 24400, received 24500), and with the MonitorC3 opened first the MonitorL15 window did (delta 100
 * and -100). {@link joinPair} opens the MonitorL15 first, so the MonitorC3 `Start` is pressed this
 * much later to land on the instant where the MonitorL15 analysis begins in session time.
 */
const SECOND_PAGE_BEHIND_MS = 100;

/** Page time after the MonitorL15 analysis ends that the MonitorL15 record gets to reach the server, in page milliseconds. */
const L15_RECORD_MARGIN_MS = 100;

/** The two models of a pair. */
export type PairModel = "monitor-l15" | "monitor-c3";

/**
 * A MonitorL15 and a MonitorC3 of one session on two pages, whose clocks and the clock of the session
 * server are moved together (TL-10: the same inputs at the same session time).
 */
export class DevicePair {
  public readonly l15: MonitorL15Page;
  public readonly c3: MonitorC3Page;
  /** The shared 12-lead view on the page of the MonitorL15. */
  public readonly l15View: TwelveLeadPage;
  /** The shared 12-lead view on the page of the MonitorC3. */
  public readonly c3View: TwelveLeadPage;
  private readonly started: StartedSession;
  private readonly serverControl: ServerControl;

  public constructor(
    l15Page: Page,
    c3Page: Page,
    started: StartedSession,
    serverControl: ServerControl,
  ) {
    this.l15 = new MonitorL15Page(l15Page);
    this.c3 = new MonitorC3Page(c3Page);
    this.l15View = new TwelveLeadPage(l15Page);
    this.c3View = new TwelveLeadPage(c3Page);
    this.started = started;
    this.serverControl = serverControl;
  }

  /**
   * Moves the clock of the session server and the clocks of both device pages by the same time, so the
   * session time of both devices stays the same instant (both pages joined at the same server time and
   * so measured the same offset). Both pages belong to one browser context and `page.clock` is the clock
   * of that context, so one step moves both pages; a step per page would move the pages twice as far as
   * the server and take the test past the 60 s of page time after which the web app measures the offset
   * again in the middle of a step. The step goes through the MonitorC3 page
   * object, which counts the page time against its budget.
   */
  public async advance(ms: number): Promise<void> {
    await this.serverControl.advanceClock(ms);
    await this.c3.advance(ms);
  }

  /** The `twelveLeadAcquired` entries that the device of this model logged so far, in the order of the log. */
  public acquired(model: PairModel): readonly LoggedEntry<"twelveLeadAcquired">[] {
    const instance = this.started.instructor
      .joinedDevices()
      .find((device) => device.deviceId === model)?.deviceInstanceId;
    return this.started.instructor
      .eventsOfType("twelveLeadAcquired")
      .filter((entry) => entry.deviceInstanceId === instance);
  }
}

/**
 * Opens the device pages of both models for the session, one after the other and without moving
 * the session clock in between, so both measure the same offset to it (the pages pause their clocks
 * at the same page time).
 */
export async function joinPair(
  context: BrowserContext,
  started: StartedSession,
  serverControl: ServerControl,
): Promise<DevicePair> {
  const l15Page = await context.newPage();
  await pinDeviceClient(l15Page);
  const c3Page = await context.newPage();
  await pinDeviceClient(c3Page);
  const pair = new DevicePair(l15Page, c3Page, started, serverControl);
  await pair.l15.open(started.created.sessionCode);
  await pair.c3.open(started.created.sessionCode);
  return pair;
}

/**
 * Switches both devices on at the same time, gives the patient sinus rhythm at 75 per minute on the
 * 12-lead cable (the cable is on while the devices start, so the MonitorL15 shows its heart rate by the
 * end of the MonitorC3 start-up) and lets both show their values. Afterwards both pages stand at the
 * boot time of the MonitorC3 in page time.
 */
export async function bootPair(pair: DevicePair, started: StartedSession): Promise<void> {
  await pair.l15.unlockAudio();
  await pair.l15.press("ON");
  await pair.c3.unlockAudio();
  await pair.c3.press("On/Off");
  await attachSinusOnCable(started.instructor, SINUS_RATE_BPM, "twelveLead");
  await pair.advance(C3_BOOT_MS);
  await pair.l15.screenFrame("home").waitFor();
  await pair.c3.screen().and(pair.c3.screen().page().locator('[data-screen="home"]')).waitFor();
  await expect(pair.l15.area("hr")).toContainText(String(SINUS_RATE_BPM));
  await expect(pair.c3.screen().getByText("IIauto", { exact: true })).toBeVisible();
}

/**
 * One acquisition on each model with the defaults for age and sex, started in the same step and
 * ended so that the MonitorL15 analysis begins at the session time of the MonitorC3 `Start` press
 * (L15-L12-015: the window ends where the analysis begins; C3-L12-026: it ends at the press). At the
 * end the MonitorL15 view has opened (Auto Print) and the MonitorC3 shows `D-ECG measured`; its view is
 * opened with `Print`. About 15 s of page time pass.
 */
export async function acquireOnBoth(pair: DevicePair): Promise<void> {
  await pair.l15.press("12-LEAD");
  await openEcg12Preview(pair.c3);
  await pair.advance(PROMPT_OPEN_MS + SETTLE_MS);
  // A press on `---` takes the default of the prompt (L15-L12-003).
  await pair.l15.pressDial();
  await pair.advance(SETTLE_MS);
  await pair.l15.pressDial();
  // The sex prompt started the acquisition; its analysis begins 11 s later, when Start is pressed.
  await pair.advance(ACQUIRE_MS + SECOND_PAGE_BEHIND_MS);
  await startWithDefaults(pair.c3);
  // The MonitorL15 analysis ends first: its record reaches the server before the session time moves
  // on, so the run record lists it before the MonitorC3 row (its analysis takes longer).
  await pair.advance(ANALYZE_MS + L15_RECORD_MARGIN_MS);
  await expect.poll(() => pair.acquired("monitor-l15")).toHaveLength(1);
  await pair.advance(ECG12_ANALYSIS_ENDED_MS - ANALYZE_MS - L15_RECORD_MARGIN_MS);
  await expect(pair.c3.ecg12Band().getByText("D-ECG measured")).toBeVisible();
  await expect(pair.l15View.sheet()).toBeVisible();
}
