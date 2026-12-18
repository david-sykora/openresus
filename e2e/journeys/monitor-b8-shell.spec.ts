import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { MonitorB8Page, STAGE_VIEWPORT } from "../pages/monitor-b8.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { joinB8, startSession } from "../support/monitor-b8-steps.js";

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** Viewport of the control panel in the journeys: the compact layout. */
const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/** The stage is 1153.85 px wide (B8-CTL-011, ADR 0026); at the 1920 x 1080 viewport it has scale 1 and is centred, so its left edge is at this client x. */
const STAGE_OFFSET_X_PX = (STAGE_VIEWPORT.width - 1153.85) / 2;

/** The centre of `power_led` in client px (B8-CTL-010: centre 117, 859 units at 1.15385 px per unit, plus the stage offset). */
const POWER_LED_CENTRE = { x: STAGE_OFFSET_X_PX + 117 * 1.15385, y: 991.16 } as const;

test.describe("MonitorB8 shell from the control panel to the on/standby button", () => {
  test("B8-SET-004 B8-SET-041 B8-SET-042 the Preparation page offers the profiles of every model with als-training chosen, names the link of the training, the MonitorB8 joins through it and its profile is offered then", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, false);
    await new ControlPanelPage(page).openSetup(
      started.created.sessionId,
      started.created.instructorToken,
    );
    const preparation = new PreparationPage(page);
    await expect(preparation.heading()).toBeVisible();
    // The setup has no model cards: the participant chooses the model on the device.
    await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
    // Until a monitor is connected the choice lists the profiles every model has.
    await expect(preparation.profileChoice().getByRole("radio")).toHaveText(
      ["Factory", "ALS training"],
      {
        timeout: JOIN_TIMEOUT_MS,
      },
    );
    await expect(page.getByRole("alert")).toHaveCount(0);

    // The link of the training opens the picker; the participant chooses the model there.
    await preparation.leaveSubpage();
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(preparation.link()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}$/u);

    const devicePage = await page.context().newPage();
    const device = new MonitorB8Page(devicePage);
    await device.open(started.created.sessionCode);
    await expect(page.getByText("connected", { exact: true })).toHaveCount(1, {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
    expect(started.instructor.joinedDevices().map((joined) => joined.deviceId)).toEqual([
      "monitor-b8",
    ]);
    await expect(device.art()).toBeVisible();
    await expect(device.screen()).toHaveAttribute("data-powered", "false");

    // Once the monitor is connected its model has a choice of its own with its profiles.
    await preparation.openMore();
    await preparation.openAdvanced();
    await expect(preparation.modelProfiles("MonitorB8").getByRole("radio")).toHaveText([
      "Factory",
      "ALS training",
      "Alarm training",
    ]);
    await expect(
      preparation.modelProfiles("MonitorB8").getByRole("radio", { name: "ALS training" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  test("the add-monitor sheet of the panel Monitor offers MonitorB8 as a card with its link", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await devices.addMonitor().click();
    await expect(devices.sheet().getByRole("radio")).toHaveCount(5);
    await expect(devices.modelCard("MonitorB8")).toBeVisible();
    await devices.modelCard("MonitorB8").click();
    await expect(devices.modelCard("MonitorB8")).toHaveAttribute("aria-checked", "true");
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-b8$/u);
  });

  test("B8-CTL-013 B8-CTL-040 the on/standby button switches the reported power state on and off, also through a press on the power symbol", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    // The profile `als-training` starts at once, so the two presses of the test are the window and the switch-off.
    const device = await joinB8(page, started, "als-training");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    const reported = devices.list();

    await expect(device.screen()).toHaveAttribute("data-powered", "false");
    await expect(reported.getByText("Connected · off", { exact: true })).toBeVisible({
      timeout: JOIN_TIMEOUT_MS,
    });

    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-powered", "true");
    await expect(reported.getByText("Connected · on", { exact: true })).toBeVisible();

    // The power symbol has no hotspot of its own: a press on it reaches the button under it (B8-CTL-013).
    // The first press opens the Powering Down window, the second switches off (B8-PWR-020, B8-PWR-022).
    await device.clickAt(POWER_LED_CENTRE);
    await expect(device.screen()).toHaveAttribute("data-power-state", "poweringDown");
    await expect(reported.getByText("Connected · on", { exact: true })).toBeVisible();
    await device.clickAt(POWER_LED_CENTRE);
    await expect(device.screen()).toHaveAttribute("data-powered", "false");
    await expect(reported.getByText("Connected · off", { exact: true })).toBeVisible();
  });

  test("B8-PWR-005 B8-SET-200 a built-in profile of MonitorB8 opens in the editor against the real server, a changed alarm limit is saved as a custom profile and applied, and the device shows the new limit after the next switch-on", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    // The profile `als-training` starts at once, so the device is on after one press.
    const device = await joinB8(page, started, "als-training");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText(/Connected/u, { timeout: JOIN_TIMEOUT_MS });
    await device.pressPower();
    await expect(device.window("hr").getByTestId("limit-high")).toHaveText("150");

    const settings = new DeviceSettingsPage(page);
    const modelRequest = page.waitForRequest(/setup-profiles.*deviceId=monitor-b8/u);
    await settings.openButton().click();
    await modelRequest;
    await expect(settings.heading()).toBeVisible();
    await expect(page.getByText("The profile could not be loaded.")).toHaveCount(0);
    await expect(settings.summary()).toHaveText("No changes");
    // `als-training` exists in every model: the detail request names the model.
    await settings.profileSelect().selectOption({ label: "ALS training" });
    await expect(page.getByText("The profile could not be loaded.")).toHaveCount(0);
    await expect(settings.summary()).toHaveText("No changes");
    await settings.openGroup("Alarms");
    const limit = settings.field("alarms.hr.high");
    await limit.getByRole("button", { name: "Increase" }).click();
    await expect(limit.getByRole("button", { name: /^Value / })).toHaveText("155");
    await expect(settings.summary()).toContainText("1 change");

    await settings.saveToProfile().click();
    await settings.saveAs("Ward alarms");
    await expect(settings.profileSelect().locator("option:checked")).toHaveText(
      "Ward alarms (custom)",
    );
    await settings.saveAndApply().click();
    await expect(settings.heading()).toBeHidden();
    // The editor closed with the frame; the panel "Monitor" shows the pending profile.
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText(/after power-on Ward alarms/u);

    // The profile applies at the next switch-on with the button, not while the monitor is on (B8-PWR-005).
    await expect(device.window("hr").getByTestId("limit-high")).toHaveText("150");
    await device.pressPower();
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "standby");
    await device.pressPower();
    await expect(device.screen()).toHaveAttribute("data-power-state", "on");
    await expect(device.window("hr").getByTestId("limit-high")).toHaveText("155");
    await expect(devices.controlledRow()).not.toContainText(/after power-on/u);
  });
});
