import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage, pinDeviceClient } from "../pages/control-panel.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { NibpGroupPage } from "../pages/nibp-group.page.js";
import { expectNoAxeViolations } from "../support/axe.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import {
  NIBP_DIASTOLIC_MMHG,
  NIBP_MAP_MMHG,
  NIBP_SYSTOLIC_MMHG,
  joinedDeviceId,
  runMeasurementUntilLogged,
  startNibpScene,
} from "../support/nibp-steps.js";

import type { TestSession } from "../fixtures/test.js";
import type { Locator, Page } from "@playwright/test";

const COMPACT = { width: 1180, height: 820 } as const;

/** Smallest side of a touch target in CSS pixels (`--target-min`, 44 px at the root font size of 16 px). */
const TARGET_MIN_PX = 44;

/** The names of the buttons among `buttons` that are smaller than a touch target. */
async function smallTargets(buttons: Locator): Promise<readonly string[]> {
  return buttons.evaluateAll((nodes, minimum) => {
    return nodes
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width < minimum || rect.height < minimum;
      })
      .map((node) => node.getAttribute("aria-label") ?? node.textContent);
  }, TARGET_MIN_PX);
}

/** Opens the device page of the session, boots it with the cuff on and starts the run. */
async function nibpDevice(page: Page, session: TestSession): Promise<MonitorL15Page> {
  await session.instructor.command({ type: "startRun" });
  const devicePage = await page.context().newPage();
  await pinDeviceClient(devicePage);
  const device = new MonitorL15Page(devicePage);
  await device.open(session.sessionCode);
  await startNibpScene(device, session.instructor);
  await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
  return device;
}

/** Opens the panel with the clock paused on the run screen and the NIBP dialog of NIBP open (MX-65). */
async function openDevices(page: Page, session: TestSession): Promise<NibpGroupPage> {
  await page.setViewportSize(COMPACT);
  await new ControlPanelPage(page).openFrozen(session.sessionId, session.instructorToken);
  const nibp = new NibpGroupPage(page);
  await nibp.open();
  return nibp;
}

test.describe("NIBP failures", () => {
  test("NX-01 an armed Motion fails the next measurement, the select returns to No, the next one gives values", async ({
    page,
    session,
  }) => {
    test.setTimeout(240_000);
    const device = await nibpDevice(page, session);
    const nibp = await openDevices(page, session);
    await expect(nibp.armSelect()).toHaveValue("none");
    await expect(nibp.disarm()).toHaveCount(0);
    await expect(nibp.failNow()).toBeDisabled();

    await nibp.armSelect().selectOption({ label: "Motion" });
    await expect.poll(() => session.instructor.eventsOfType("setNextNibpFailure")).toHaveLength(1);
    expect(session.instructor.eventsOfType("setNextNibpFailure")[0]?.payload).toEqual({
      deviceInstanceId: session.instructor.deviceInstanceId(),
      kind: "motion",
    });
    await expect(nibp.armSelect()).toHaveValue("motion");
    await expect(nibp.disarm()).toBeVisible();

    await device.press("NIBP");
    await expect(nibp.measuringLine()).toBeVisible();
    await expect(nibp.failNow()).toBeEnabled();
    await runMeasurementUntilLogged(device, session.instructor, "nibpFailed", 1);
    expect(session.instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("motion");
    await expect(device.messageArea()).toContainText("NIBP Motion");
    await expect(device.area("nibp")).not.toContainText(String(NIBP_SYSTOLIC_MMHG));

    // The device consumed the armed failure: the select is back on No and Cancel is gone.
    await expect(nibp.armSelect()).toHaveValue("none");
    await expect(nibp.disarm()).toHaveCount(0);
    await expect(nibp.measuringLine()).toHaveCount(0);
    await expect(nibp.failNow()).toBeDisabled();

    // The next measurement gives values.
    await device.press("NIBP");
    await runMeasurementUntilLogged(device, session.instructor, "nibpMeasured", 1);
    expect(session.instructor.eventsOfType("nibpMeasured")[0]?.payload).toMatchObject({
      systolic: NIBP_SYSTOLIC_MMHG,
      diastolic: NIBP_DIASTOLIC_MMHG,
      mean: NIBP_MAP_MMHG,
    });
    await expect(device.area("nibp")).toContainText(String(NIBP_SYSTOLIC_MMHG));
  });

  test("NX-01 Cancel clears an armed failure and the select returns to No", async ({
    page,
    session,
  }) => {
    test.setTimeout(240_000);
    await nibpDevice(page, session);
    const nibp = await openDevices(page, session);

    await nibp.armSelect().selectOption({ label: "Overpressure" });
    await expect(nibp.armSelect()).toHaveValue("overpressure");
    await nibp.disarm().click();

    await expect.poll(() => session.instructor.eventsOfType("setNextNibpFailure")).toHaveLength(2);
    expect(session.instructor.eventsOfType("setNextNibpFailure")[1]?.payload).toMatchObject({
      kind: null,
    });
    await expect(nibp.armSelect()).toHaveValue("none");
    await expect(nibp.disarm()).toHaveCount(0);
  });

  test("NX-01 Fail now fails the running measurement; a dialog left open stays open when the measurement ends", async ({
    page,
    session,
  }) => {
    test.setTimeout(240_000);
    const device = await nibpDevice(page, session);
    const nibp = await openDevices(page, session);

    // The dialog opens with Weak pulse; the measurement ends while it is open.
    await device.press("NIBP");
    await expect(nibp.failNow()).toBeEnabled();
    await nibp.failNow().click();
    await expect(nibp.dialog()).toBeVisible();
    await expect(nibp.dialogKind()).toHaveValue("weakPulse");
    await expect(nibp.dialogIdle()).toHaveCount(0);
    await runMeasurementUntilLogged(device, session.instructor, "nibpMeasured", 1);
    await expect(nibp.dialog()).toBeVisible();
    await expect(nibp.dialogIdle()).toBeVisible();
    await expect(nibp.dialogFail()).toBeDisabled();
    await nibp.dialogCancel().click();
    await expect(nibp.dialog()).toHaveCount(0);
    expect(session.instructor.eventsOfType("failNibpNow")).toHaveLength(0);

    // A second measurement is failed at once with the kind chosen in the dialog.
    await device.press("NIBP");
    await expect(nibp.failNow()).toBeEnabled();
    await nibp.failNow().click();
    await nibp.dialogKind().selectOption({ label: "Air leak" });
    await nibp.dialogFail().click();
    await expect(nibp.dialog()).toHaveCount(0);
    await expect.poll(() => session.instructor.eventsOfType("failNibpNow")).toHaveLength(1);
    expect(session.instructor.eventsOfType("failNibpNow")[0]?.payload.kind).toBe("airLeak");
    await expect
      .poll(async () => {
        await device.advance(250);
        return session.instructor.eventsOfType("nibpFailed").length;
      })
      .toBe(1);
    expect(session.instructor.eventsOfType("nibpFailed")[0]?.payload.kind).toBe("airLeak");
    await expect(device.messageArea()).toContainText("NIBP Air Leak");
    await expect(nibp.failNow()).toBeDisabled();
    await expect(nibp.measuringLine()).toHaveCount(0);
  });

  test("axe finds no violation with the NIBP group armed and measuring and with the dialog open; every target is 44 px", async ({
    browser,
    context,
    session,
  }) => {
    test.setTimeout(240_000);
    await session.instructor.command({ type: "startRun" });
    const devicePage = await context.newPage();
    await pinDeviceClient(devicePage);
    const device = new MonitorL15Page(devicePage);
    await device.open(session.sessionCode);
    await startNibpScene(device, session.instructor);
    await session.instructor.command({
      type: "setNextNibpFailure",
      deviceInstanceId: joinedDeviceId(session.instructor),
      kind: "motion",
    });

    // The page clock of a browser context is shared by its pages, and axe needs timers: the panel
    // gets a context of its own, whose clock runs.
    const panelContext = await browser.newContext({ baseURL: PREVIEW_ORIGIN, locale: "en-US" });
    try {
      const panelPage = await panelContext.newPage();
      await panelPage.setViewportSize(COMPACT);
      await new ControlPanelPage(panelPage).open(session.sessionId, session.instructorToken);
      const nibp = new NibpGroupPage(panelPage);
      await nibp.open();
      await expect(nibp.armSelect()).toHaveValue("motion");
      await expectNoAxeViolations(panelPage);

      await device.press("NIBP");
      await expect(nibp.measuringLine()).toBeVisible();
      await expectNoAxeViolations(panelPage);
      expect(await smallTargets(nibp.group().getByRole("button"))).toEqual([]);
      const select = await nibp.armSelect().boundingBox();
      expect(select?.height ?? 0).toBeGreaterThanOrEqual(TARGET_MIN_PX);

      await nibp.failNow().click();
      await expect(nibp.dialog()).toBeVisible();
      await expectNoAxeViolations(panelPage);
      expect(await smallTargets(nibp.dialog().getByRole("button"))).toEqual([]);
    } finally {
      await panelContext.close();
    }
  });
});
