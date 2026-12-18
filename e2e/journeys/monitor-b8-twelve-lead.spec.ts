import { expect, test } from "../fixtures/test.js";
import { TwelveLeadPage } from "../pages/twelve-lead.page.js";
import { advanceTogether } from "../support/monitor-b8-steps.js";
import { jumpTogether, openTwelveLeadView } from "../support/monitor-b8-visual.js";

/**
 * Time after the opening at which the 10 s count is over and a margin is behind it: 12 s. The page
 * clock jumps over it: the fifteen canvases of the view cost 5 s of real time per second of page time
 * when a frame runs every 16 ms (the same reason as in `monitor-b8-twelve-lead.spec.ts` of the
 * baselines).
 */
const READY_MS = 12_000;

/** From the press of `12 Lead Now` to the end of the analysis with a margin: the analysis lasts 0.8 s (B8-L12-015). */
const ANALYSIS_ENDED_MS = 1_000;

/** The time a switched-off monitor waits to show that no record comes after the analysis would have ended. */
const AFTER_SWITCH_OFF_MS = 2_000;

/** The middle of the HR window of the screen in logical px (B8-SCR-044). */
const HR_WINDOW = { x: 1119, y: 214 } as const;

test.describe("MonitorB8 12-lead journeys", () => {
  test("B8-L12-003 B8-L12-013 B8-L12-015 B8-L12-016 B8-L12-020 TL-12 the 12-lead analysis from Procedures completes, twelveLeadAcquired reaches the run record and the shared 12-lead view shows the record of the monitor", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openTwelveLeadView(page, serverControl, "twelveLead");
    const shared = new TwelveLeadPage(page);
    await expect(shared.recordsButton()).toHaveCount(0);
    await expect(device.twelveLeadKey("now")).toHaveAttribute("data-enabled", "false");
    await jumpTogether(device, serverControl, READY_MS);
    await expect(device.twelveLeadKey("now")).toHaveAttribute("data-enabled", "true");
    await device.touchElement(device.twelveLeadKey("now"));
    await advanceTogether(device, serverControl, ANALYSIS_ENDED_MS);
    await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "report");

    await expect.poll(() => instructor.eventsOfType("twelveLeadAcquired")).toHaveLength(1);
    expect(instructor.eventsOfType("twelveLeadAcquired")[0]?.payload).toMatchObject({
      ageDefaulted: true,
      sex: "male",
    });
    await expect(shared.sheet()).toBeVisible();
    await expect(shared.cells()).toHaveCount(13);
    await shared.closeButton().click();
    await expect(shared.sheet()).toHaveCount(0);
    await expect(shared.recordsButton()).toBeVisible();
    await shared.recordsButton().click();
    await expect(shared.listRows()).toHaveCount(1);
  });

  test("B8-L12-004 B8-L12-019 the 12-lead view opens from the ECG menu as well, and Home leaves it", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openTwelveLeadView(page, serverControl, "twelveLead");
    await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "realTime");
    await device.touchElement(device.menuKey("home"));
    await expect(device.twelveLeadView()).toHaveCount(0);

    await device.touchScreenAt(HR_WINDOW);
    await expect(device.panel()).toHaveAttribute("data-menu", "ecg");
    await device.touchElement(device.panelControl("twelveLeadAnalysis"));
    await expect(device.twelveLeadView()).toHaveAttribute("data-phase", "realTime");
    await expect(device.panel()).toHaveCount(0);
  });

  test("B8-L12-019 B8-PWR-025 an analysis that is not finished at the switch-off makes no record", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openTwelveLeadView(page, serverControl, "twelveLead");
    await jumpTogether(device, serverControl, READY_MS);
    await device.touchElement(device.twelveLeadKey("now"));
    // The page clock is paused: the analysis of 0.8 s has not ended when the button is pressed twice.
    await device.pressPower();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
    await advanceTogether(device, serverControl, AFTER_SWITCH_OFF_MS);
    // The run record has the switch-off, so everything the device sent before it has arrived.
    await expect
      .poll(() => instructor.eventsOfType("powerChanged").map((entry) => entry.payload.on))
      .toEqual([true, false]);
    expect(instructor.eventsOfType("twelveLeadAcquired")).toHaveLength(0);
    await expect(new TwelveLeadPage(page).recordsButton()).toHaveCount(0);
  });
});
