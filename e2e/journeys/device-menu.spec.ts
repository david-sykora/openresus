import { expect, test } from "../fixtures/test.js";
import { DeviceMenuPage, boxesIntersect } from "../pages/device-menu.page.js";
import { DevicePickerPage } from "../pages/device-picker.page.js";
import { LandingPage } from "../pages/landing.page.js";
import { PORTRAIT_SCALE_ONE_VIEWPORT, PORTRAIT_VIEWPORT } from "../pages/monitor-g1.page.js";
import { expectNoAxeViolations } from "../support/axe.js";

import type { MenuPageBox, MenuViewport } from "../pages/device-menu.page.js";
import type { Page } from "@playwright/test";

/** How long a device join may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** The five devices of the app (DM-13). */
const DEVICES = ["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"] as const;

/** The window sizes of the overlap guard (DM-13). */
const GUARD_VIEWPORTS: readonly MenuViewport[] = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
];

/** The size of the button and its distance from the left and bottom edges of the window (DM-01). */
const BUTTON_SIZE_PX = 44;
const BUTTON_MARGIN_PX = 12;

/** The window of the journeys that use a device with art at scale 1. */
const STAGE_VIEWPORT: MenuViewport = { width: 1920, height: 1080 };

test.describe("the button of the device page menu", () => {
  for (const deviceId of DEVICES) {
    for (const viewport of GUARD_VIEWPORTS) {
      test(`DM-01 DM-13 ${deviceId} at ${String(viewport.width)} x ${String(viewport.height)}: the button is 44 x 44 px, 12 px from the corner and covers no control of the stage`, async ({
        page,
        serverControl,
      }) => {
        const created = await serverControl.createSession([deviceId]);
        const menu = new DeviceMenuPage(page);
        await menu.open(created.sessionCode, deviceId, viewport);
        await menu.waitForStageScale(viewport);
        await expect(menu.button()).toBeVisible({ timeout: JOIN_TIMEOUT_MS });

        const box = await menu.buttonBox();
        expect(box).toEqual({
          x: BUTTON_MARGIN_PX,
          y: viewport.height - BUTTON_MARGIN_PX - BUTTON_SIZE_PX,
          width: BUTTON_SIZE_PX,
          height: BUTTON_SIZE_PX,
        });
        const controls = await menu.stageControlBoxes();
        expect(controls.length).toBeGreaterThan(0);
        const covered = controls.filter((control) => boxesIntersect(box, control));
        expect(covered).toEqual([]);
      });
    }
  }
});

test.describe("the menu of a device page", () => {
  test("DM-03 DM-06 DM-07 opens, turns the sound off and on again, and closes with Escape", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT);
    await expect(menu.button()).toHaveAttribute("aria-expanded", "false");
    await menu.openMenu();
    await expect(menu.button()).toHaveAttribute("aria-expanded", "true");
    await expect(menu.dialog().getByRole("heading", { name: "Menu", level: 2 })).toBeVisible();
    await expect(menu.trainingLine()).toHaveText(`MonitorL15 · Training ${session.sessionCode}`);
    await expect(menu.soundSwitch()).toHaveAttribute("aria-checked", "true");
    await expect(menu.soundOffText()).toBeHidden();

    await menu.soundSwitch().click();
    await expect(menu.soundSwitch()).toHaveAttribute("aria-checked", "false");
    await expect(menu.soundOffText()).toBeVisible();
    await expect(menu.dialog()).toBeVisible();
    await menu.soundSwitch().click();
    await expect(menu.soundSwitch()).toHaveAttribute("aria-checked", "true");
    await expect(menu.soundOffText()).toBeHidden();
    await menu.soundSwitch().click();

    await page.keyboard.press("Escape");
    await expect(menu.dialog()).toBeHidden();
    await expect(menu.button()).toBeFocused();
    await expect(menu.soundOffText()).toBeVisible();
  });

  test("DM-07 with sound=off the switch starts at Off and the menu can turn the sound on", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT, "?sound=off");
    await expect(menu.soundOffText()).toBeVisible();
    await menu.openMenu();
    await expect(menu.soundSwitch()).toHaveAttribute("aria-checked", "false");
    await menu.soundSwitch().click();
    await expect(menu.soundSwitch()).toHaveAttribute("aria-checked", "true");
    await expect(menu.soundOffText()).toBeHidden();
  });

  test("DM-08 Change device lands on the picker of the same training, without a question", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT);
    await menu.openMenu();
    await menu.action("Change device").click();
    await expect(new DevicePickerPage(page).heading()).toHaveText("Choose a device");
    expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}`);
  });

  test("DM-09 Home asks first, Back returns to the rows and the confirming button lands on the landing page", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT);
    await menu.openMenu();
    await menu.action("Home page").click();
    await expect(menu.confirmation()).toHaveText("Go to the home page?");
    await expect(menu.action("Back")).toBeFocused();
    await menu.action("Back").click();
    await expect(menu.action("Home page")).toBeFocused();
    expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}/monitor-l15`);

    await menu.action("Home page").click();
    await menu.action("Leave").click();
    await expect(new LandingPage(page).codeField()).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/");
    await expect.poll(() => session.instructor.joinedDevices()[0]?.connected).toBe(false);
  });

  test("DM-10 DM-11 Leave disconnects the device and Join again runs it again as the same device", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT);
    await expect.poll(() => session.instructor.joinedDevices()[0]?.connected).toBe(true);
    const instanceId = session.instructor.deviceInstanceId();

    await menu.openMenu();
    await menu.action("Leave training").click();
    await expect(menu.confirmation()).toHaveText("Leave the training?");
    await menu.action("Leave").click();
    await expect(menu.leftHeading()).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/d/${session.sessionCode}/monitor-l15`);
    await expect(menu.trainingLine()).toHaveText(`MonitorL15 · Training ${session.sessionCode}`);
    await expect(menu.button()).toHaveCount(0);
    await expect.poll(() => session.instructor.joinedDevices()[0]?.connected).toBe(false);

    await menu.rejoinButton().click();
    await expect(menu.button()).toBeVisible({ timeout: JOIN_TIMEOUT_MS });
    await expect(page.getByTestId("screen")).toBeVisible();
    await expect.poll(() => session.instructor.joinedDevices()[0]?.connected).toBe(true);
    expect(session.instructor.deviceInstanceId()).toBe(instanceId);
    expect(session.instructor.joinedDevices()).toHaveLength(1);
  });

  test("DM-11 the Home page link of the left page goes to the landing page", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT);
    await menu.openMenu();
    await menu.action("Leave training").click();
    await menu.action("Leave").click();
    await menu.homeLink().click();
    await expect(new LandingPage(page).codeField()).toBeVisible();
  });

  test("DM-17 axe finds no violation on the open menu, on both confirmations and on the left page", async ({
    page,
    session,
  }) => {
    const menu = new DeviceMenuPage(page);
    await menu.open(session.sessionCode, "monitor-l15", STAGE_VIEWPORT);
    await menu.openMenu();
    await expectNoAxeViolations(page);
    await menu.action("Home page").click();
    await expect(menu.confirmation()).toHaveText("Go to the home page?");
    await expectNoAxeViolations(page);
    await menu.action("Back").click();
    await menu.action("Leave training").click();
    await expect(menu.confirmation()).toHaveText("Leave the training?");
    await expectNoAxeViolations(page);
    await menu.action("Leave").click();
    await expect(menu.leftHeading()).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

/** The height of the free bar under the MonitorG1 portrait stage (DM-23): the button and 12 px above and below it. */
const BAR_PX = 68;

/** The height of the MonitorG1 portrait stage in stage px (G1-STG-002). */
const G1_PORTRAIT_STAGE_HEIGHT_PX = 844;

/** The box of the fixed stage on the page, once the stage has the width it is expected to have. */
async function settledStageBox(page: Page, expectedWidth: number): Promise<MenuPageBox> {
  const stage = page.getByTestId("fixed-stage").first();
  await expect
    .poll(async () => (await stage.boundingBox())?.width ?? 0, { timeout: JOIN_TIMEOUT_MS })
    .toBeCloseTo(expectedWidth, 0);
  const box = await stage.boundingBox();
  if (box === null) {
    throw new Error("The fixed stage has no box");
  }
  return box;
}

test.describe("the free bar under the MonitorG1 portrait stage", () => {
  test("DM-24 DM-20 DM-23 DM-13 at 390 x 844 the stage is scaled by 776 / 844 above the free 68 px bar, the button lies in the bar and no control of the stage is under it", async ({
    page,
    serverControl,
  }) => {
    const created = await serverControl.createSession(["monitor-g1"]);
    const menu = new DeviceMenuPage(page);
    await menu.open(created.sessionCode, "monitor-g1", PORTRAIT_VIEWPORT);
    const scale = (PORTRAIT_VIEWPORT.height - BAR_PX) / G1_PORTRAIT_STAGE_HEIGHT_PX;
    const stage = await settledStageBox(page, 390 * scale);

    expect(stage.height).toBeCloseTo(G1_PORTRAIT_STAGE_HEIGHT_PX * scale, 1);
    expect(stage.y).toBe(0);
    expect(stage.y + stage.height).toBeLessThanOrEqual(PORTRAIT_VIEWPORT.height - BAR_PX + 0.001);
    const box = await menu.buttonBox();
    expect(box).toEqual({
      x: BUTTON_MARGIN_PX,
      y: PORTRAIT_VIEWPORT.height - BUTTON_MARGIN_PX - BUTTON_SIZE_PX,
      width: BUTTON_SIZE_PX,
      height: BUTTON_SIZE_PX,
    });
    // The button lies inside the bar: below the stage, with the same 12 px above and below it.
    expect(box.y).toBeGreaterThanOrEqual(stage.y + stage.height);
    expect(box.y - (PORTRAIT_VIEWPORT.height - BAR_PX)).toBe(BUTTON_MARGIN_PX);
    const controls = await menu.stageControlBoxes();
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.filter((control) => boxesIntersect(box, control))).toEqual([]);
    for (const control of controls) {
      expect(control.y + control.height).toBeLessThanOrEqual(
        PORTRAIT_VIEWPORT.height - BAR_PX + 0.5,
      );
    }
  });

  test("DM-24 at 390 x 912 the scale is exactly 1 and the stage box is the 390 x 844 px at the top of the page", async ({
    page,
    serverControl,
  }) => {
    const created = await serverControl.createSession(["monitor-g1"]);
    const menu = new DeviceMenuPage(page);
    await menu.open(created.sessionCode, "monitor-g1", PORTRAIT_SCALE_ONE_VIEWPORT);
    const stage = await settledStageBox(page, 390);
    expect(stage).toEqual({ x: 0, y: 0, width: 390, height: G1_PORTRAIT_STAGE_HEIGHT_PX });
    const box = await menu.buttonBox();
    expect(box.y).toBe(PORTRAIT_SCALE_ONE_VIEWPORT.height - BUTTON_MARGIN_PX - BUTTON_SIZE_PX);
    expect(box.y).toBeGreaterThanOrEqual(G1_PORTRAIT_STAGE_HEIGHT_PX);
  });

  test("DM-21 a device with art keeps its stage at a portrait window: no bar is kept free under it", async ({
    page,
    serverControl,
  }) => {
    const created = await serverControl.createSession(["monitor-l15"]);
    const menu = new DeviceMenuPage(page);
    await menu.open(created.sessionCode, "monitor-l15", PORTRAIT_VIEWPORT);
    await menu.waitForStageScale(PORTRAIT_VIEWPORT);
    const stage = await page.getByTestId("fixed-stage").first().boundingBox();
    if (stage === null) {
      throw new Error("The fixed stage has no box");
    }
    // The stage is centred in the whole window (the 844 px), not in the window minus a bar.
    expect(stage.y + stage.height / 2).toBeCloseTo(PORTRAIT_VIEWPORT.height / 2, 0);
  });
});
