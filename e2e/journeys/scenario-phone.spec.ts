import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { RunPage } from "../pages/run.page.js";
import { ScenarioViewPage } from "../pages/scenario-view.page.js";

import type { Page } from "@playwright/test";

const PHONE = { width: 390, height: 844 } as const;

/** Past the 300 s without a shock after which `als-adult` deteriorates to asystole. */
const DETERIORATION_DUE_MS = 301_000;

test.describe("scenario on the phone", () => {
  test("MX-11 MX-14 MX-15 on a phone the setup chooses a scenario, the phase strip sits under the header, the pending bar stays reachable and a tap on a phase asks in a bottom sheet", async ({
    page,
    session,
    serverControl,
  }) => {
    test.setTimeout(180_000);
    const { instructor } = session;
    await page.setViewportSize(PHONE);
    const panel = new ControlPanelPage(page);

    // The setup on the phone: the picker is a subpage of its own.
    await panel.openSetup(session.sessionId, session.instructorToken);
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    await preparation.chooseScenario("ALS adult");
    await expect(preparation.chosenScenario("ALS adult")).toBeVisible();
    await preparation.openControl().click();
    await preparation.startRun().click();
    await expect.poll(() => instructor.eventsOfType("startRun")).toHaveLength(1);

    // The strip is a row of cards under the header; there is no navigation and no right column at any width (MX-90).
    const run = new RunPage(page);
    await expect(run.phaseStrip()).toBeVisible();
    await expect(page.getByRole("region", { name: /^SCENARIO · / })).toHaveCount(0);
    await expect(page.getByRole("complementary")).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    const header = await panel.header().boundingBox();
    const strip = await run.phaseStrip().boundingBox();
    expect(strip?.y ?? 0).toBeGreaterThanOrEqual((header?.y ?? 0) + (header?.height ?? 0));
    await expect(run.phaseStrip()).toBeInViewport({ ratio: 1 });

    // The cards are 138 px wide with a target of 44 px at least; the row scrolls, the page does not.
    await expectCardSizes(run);
    await expectNoDocumentScroll(page);

    // Without a shock the deterioration becomes pending: the red bar stays on the screen with both buttons.
    await serverControl.advanceClock(DETERIORATION_DUE_MS);
    await expect(run.transitionBar()).toHaveAttribute("data-kind", "pending");
    await expect(run.transitionBar()).toHaveAttribute("data-deterioration", "true");
    await expect(run.transitionBar().getByRole("button", { name: "Now" })).toBeInViewport({
      ratio: 1,
    });
    await expect(run.transitionBar().getByRole("button", { name: "Cancel" })).toBeInViewport({
      ratio: 1,
    });
    await expectNoDocumentScroll(page);

    // A tap on a phase asks in a bottom sheet; "Cancel" leaves everything as it was.
    await expectBottomSheetJump(run);
    expect(instructor.eventsOfType("scenarioPhaseEntered")).toHaveLength(1);

    // The panel "Tasks" covers the window on the phone and keeps the page free of a horizontal
    // scroll.
    const view = new ScenarioViewPage(page);
    await view.openPanel();
    await expect(view.region()).toBeVisible();
    await expect(view.endButton()).toBeInViewport({ ratio: 1 });
    await expectNoDocumentScroll(page);
  });
});

/** The cards of the strip are 138 px wide and 44 px high at least, and the row scrolls inside itself. */
async function expectCardSizes(run: RunPage): Promise<void> {
  const cards = await run.phaseStrip().getByRole("button").all();
  expect(cards).toHaveLength(9);
  for (const card of cards.slice(0, 2)) {
    const box = await card.boundingBox();
    expect(Math.round(box?.width ?? 0)).toBe(138);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  expect(await run.phaseStrip().evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
}

/** A tap on a phase opens the question as a bottom sheet over the full width; "Cancel" gives the focus back. */
async function expectBottomSheetJump(run: RunPage): Promise<void> {
  const second = run.phaseCard(/^2\. VF – cycle 2/u);
  await second.click();
  const dialog = run.jumpDialog();
  await expect(dialog).toBeVisible();
  const sheet = await dialog.boundingBox();
  expect((sheet?.y ?? 0) + (sheet?.height ?? 0)).toBeCloseTo(PHONE.height, 0);
  expect(sheet?.width ?? 0).toBeCloseTo(PHONE.width, 0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(second).toBeFocused();
}

/** The page does not scroll in either direction (the run screen is exactly the window). */
async function expectNoDocumentScroll(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
    innerHeight: window.innerHeight,
  }));
  expect(size.width).toBeLessThanOrEqual(PHONE.width);
  expect(size.height).toBeLessThanOrEqual(size.innerHeight);
}
