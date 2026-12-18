import { InstructorCommandSchema } from "@openresus/protocol";

import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { EventSheetPage } from "../pages/event-sheet.page.js";
import {
  APP_SCREENSHOT_SIZES,
  expectAppScreenshot,
  requireVisualContainer,
} from "./visual-support.js";

test.beforeEach(() => {
  requireVisualContainer();
});

test("event-sheet baseline: the sheet over the run screen with a tally and an entered call", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(60_000);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
    }),
  );
  await serverControl.advanceClock(30_000);
  await session.instructor.command(
    InstructorCommandSchema.parse({ type: "recordEvent", catalogueItemId: "ems-called" }),
  );
  await serverControl.advanceClock(20_000);

  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.content()).toBeVisible();
  const sheet = new EventSheetPage(page);
  await sheet.open();
  await expect(sheet.tally("Adrenalin")).toHaveText(/^1× · \d+:\d\d · /u);
  await expect(sheet.tile(/^ZZS volána/u)).toContainText(/\d+:\d\d/u);
  // The pointer rests on the button that opened the sheet; move it off so the bar shows no hover.
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "event-sheet", APP_SCREENSHOT_SIZES.compact);
});

test("MD-04 more-drugs baseline: the catalogue dialog with the grid, a tally and the tile for another drug", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(60_000);
  await session.instructor.command(
    InstructorCommandSchema.parse({
      type: "recordEvent",
      catalogueItemId: "atropine",
      doseText: "1 mg",
      route: "iv",
    }),
  );
  await serverControl.advanceClock(20_000);

  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize(APP_SCREENSHOT_SIZES.compact);
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.content()).toBeVisible();
  const sheet = new EventSheetPage(page);
  await sheet.open();
  await sheet.dialog().getByRole("button", { name: "Vyhledat v katalogu…" }).click();
  const catalogue = page.getByRole("dialog", { name: "Další léky" });
  await expect(catalogue).toBeVisible();
  await expect(catalogue.getByRole("button", { name: "Atropin 1 mg" })).toContainText(
    /^Atropin1 mg1× · \d+:\d\d · /u,
  );
  await page.mouse.move(600, 4);
  await expectAppScreenshot(page, "more-drugs", APP_SCREENSHOT_SIZES.compact);
});

test("MX-82 event-dialog-phone baseline: the bottom sheet in one column at 390 px", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(90_000);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
  const sheet = new EventSheetPage(page);
  await sheet.open();
  await page.mouse.move(200, 4);
  await expectAppScreenshot(page, "event-dialog-phone", { width: 390, height: 844 });
});

test("MX-82 event-dialog-portrait baseline: the centred dialog in two columns at 820 px", async ({
  page,
  session,
  serverControl,
}) => {
  await session.instructor.command({ type: "startRun" });
  await serverControl.advanceClock(90_000);
  const panel = new ControlPanelPage(page);
  await panel.useCzech();
  await page.setViewportSize({ width: 820, height: 1180 });
  await panel.openFrozen(session.sessionId, session.instructorToken);
  await expect(panel.dock()).toHaveAttribute("data-enabled", "true");
  const sheet = new EventSheetPage(page);
  await sheet.open();
  await page.mouse.move(410, 4);
  await expectAppScreenshot(page, "event-dialog-portrait", { width: 820, height: 1180 });
});
