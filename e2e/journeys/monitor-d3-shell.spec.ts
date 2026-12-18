import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DeviceSettingsPage } from "../pages/device-settings.page.js";
import { DeviceTabPage } from "../pages/device-tab.page.js";
import { STAGE_VIEWPORT } from "../pages/monitor-b8.page.js";
import { MonitorD3Page } from "../pages/monitor-d3.page.js";
import { PreparationPage } from "../pages/preparation.page.js";
import { startSession } from "../support/monitor-b8-steps.js";
import { advanceInSteps, joinD3 } from "../support/monitor-d3-steps.js";

import type { StagePoint } from "../pages/monitor-b8.page.js";

/** How long a device join and a following session:state may take. */
const JOIN_TIMEOUT_MS = 20_000;

/** Viewport of the control panel in the journeys: the compact layout. */
const PANEL_VIEWPORT = { width: 1180, height: 820 } as const;

/** The time after the turn of the knob at which the main screen has been there for 2 s (D3-PWR-010), and the steps the clocks move in. */
const SWITCH_ON_MS = 4000;
const STEP_MS = 500;

/** The time from the turn to off to the dark screen: the countdown and the closing phase (D3-PWR-020, D3-PWR-023). */
const SWITCH_OFF_MS = 12_500;

/** The art fills the stage, which is 1301.20 px wide at 1.301205 stage px per unit (D3-CTL-011, ADR 0026); at the 1920 x 1080 viewport the stage has scale 1 and is centred, so its left edge is at this client x. */
const STAGE_OFFSET_X_PX = (STAGE_VIEWPORT.width - 1301.2) / 2;
const PX_PER_UNIT = 1.301205;

/** The centre of an element of the layout in client px of that viewport, from its centre in art units (D3-CTL-010). */
function stagePoint(xUnits: number, yUnits: number): StagePoint {
  return { x: STAGE_OFFSET_X_PX + xUnits * PX_PER_UNIT, y: yUnits * PX_PER_UNIT };
}

/** The five indicator elements with their centre in art units (D3-CTL-010, D3-CTL-013). */
const INDICATORS: readonly (readonly [string, StagePoint])[] = [
  ["alarmLamp", stagePoint(500, 14.5)],
  ["ledAc", stagePoint(158, 484)],
  ["ledBattery", stagePoint(201, 484)],
  ["ledService", stagePoint(238, 484)],
  ["ledOk", stagePoint(279, 484)],
];

/** The 20 accessible names of the controls in the order of D3-CTL-014. */
const CONTROL_NAMES = [
  "Lead Select",
  "Gain",
  "NIBP",
  "Alarm Pause",
  "Event",
  "Menu",
  "Navigation knob",
  "Mode Select knob",
  "Manual Defib",
  "Monitor",
  "Off",
  "Pacer",
  "AED",
  "Energy down",
  "Energy up",
  "Charge",
  "Shock",
  "Soft key 1",
  "Soft key 2",
  "Soft key 3",
];

test.describe("MonitorD3 shell from the control panel to the device art", () => {
  test("MP-09 D3-SET-004 D3-SET-051 the training setup offers the profiles of every model with als-training chosen, names the link of the training, the MonitorD3 joins through it and its profile is offered then", async ({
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
    // The setup has no model cards: the participant chooses the model on the device (MP-09).
    await preparation.expectAlsDefault(JOIN_TIMEOUT_MS);
    // Until a monitor is connected the choice lists the profiles every model has (MP-09, SX-43).
    await expect(preparation.profileChoice().getByRole("radio")).toHaveText(
      ["Factory", "ALS training"],
      {
        timeout: JOIN_TIMEOUT_MS,
      },
    );
    await expect(page.getByRole("alert")).toHaveCount(0);

    // The link of the training opens the picker; the participant chooses the model there (MP-09).
    await preparation.leaveSubpage();
    await expect(preparation.connectHeading()).toBeVisible();
    await expect(preparation.link()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}$/u);

    const devicePage = await page.context().newPage();
    const device = new MonitorD3Page(devicePage);
    await device.open(started.created.sessionCode);
    await expect(page.getByText("connected", { exact: true })).toHaveCount(1, {
      timeout: JOIN_TIMEOUT_MS,
    });
    await expect.poll(() => started.instructor.deviceInstanceId()).toBeDefined();
    expect(started.instructor.joinedDevices().map((joined) => joined.deviceId)).toEqual([
      "monitor-d3",
    ]);
    await expect(device.art()).toBeVisible();
    await expect(device.screen()).toHaveAttribute("data-powered", "false");

    // Once the monitor is connected its model has a choice of its own with its profiles (SX-44).
    await preparation.openMore();
    await preparation.openAdvanced();
    await expect(preparation.modelProfiles("MonitorD3").getByRole("radio")).toHaveText([
      "Factory",
      "ALS training",
      "AED training",
    ]);
    await expect(
      preparation.modelProfiles("MonitorD3").getByRole("radio", { name: "ALS training" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  test("the add-monitor sheet of the panel Monitor offers MonitorD3 as a fourth card with its link", async ({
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
    await expect(devices.modelCard("MonitorD3")).toBeVisible();
    await devices.modelCard("MonitorD3").click();
    await expect(devices.modelCard("MonitorD3")).toHaveAttribute("aria-checked", "true");
    await expect(devices.openHere()).toHaveAttribute("href", /\/d\/[A-Z0-9]{6}\/monitor-d3$/u);
  });

  test("D3-CTL-014 the device page shows the art with the 20 named controls over a black 800 x 480 screen", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    const device = await joinD3(page, started, "als-training");
    await expect(device.art()).toBeVisible();
    expect(await device.controlNames()).toEqual(CONTROL_NAMES);
    await expect(device.controls()).toHaveCount(20);
    const sub = await device.subStage().boundingBox();
    // One scale per axis, no letterbox (D3-SCR-003, D3-CTL-011): 709.15 x 402.07 at 464.24, 135.32.
    expect(sub?.width).toBeCloseTo(709.15, 0);
    expect(sub?.height).toBeCloseTo(402.07, 0);
    expect(sub?.x).toBeCloseTo(464.24, 0);
    expect(sub?.y).toBeCloseTo(135.32, 0);
    await expect(device.screen()).toHaveCSS("background-color", "rgb(0, 0, 0)");
    await expect(device.screen()).toHaveAttribute("data-powered", "false");
  });

  test("D3-CTL-013 a press on the alarm lamp or on one of the four status indicators reaches no control", async ({
    page,
    serverControl,
  }) => {
    const started = await startSession(page, serverControl, true);
    const device = await joinD3(page, started, "als-training");
    await expect(device.art()).toBeVisible();
    for (const [id, point] of INDICATORS) {
      const under = await device.elementAt(point);
      expect(under.insideButton, id).toBe(false);
      await device.clickAt(point);
    }
    await expect(device.screen()).toHaveAttribute("data-powered", "false");
    // A control next to them does take the press: Charge has a hotspot at its centre 852, 447 (D3-CTL-010).
    const charge = await device.elementAt(stagePoint(852, 447));
    expect(charge.insideButton).toBe(true);
  });

  test("D3-SET-004 the panel Monitor lists the joined MonitorD3 with its one battery slot labelled Battery as a plain percentage and the mains switch, and a press on a key changes nothing while it is off", async ({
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
    const device = await joinD3(page, started, "als-training");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText("MonitorD3", { timeout: JOIN_TIMEOUT_MS });
    await expect(devices.list().getByText("Connected · off", { exact: true })).toBeVisible();
    await expect(devices.slotBattery("Battery")).toBeVisible();
    // No battery condition is set yet, so the select shows no level; the levels are plain
    // percentages.
    await expect(devices.slotBattery("Battery")).toHaveValue("");
    await expect(devices.slotBattery("Battery 2")).toHaveCount(0);
    await expect(devices.slotBattery("Battery").locator("option:checked")).toHaveCount(1);
    await devices.slotBattery("Battery").selectOption("84");
    await expect
      .poll(() => started.instructor.eventsOfType("setBattery").at(-1)?.payload)
      .toMatchObject({ well: 1, levelPercent: 84 });
    await expect(devices.slotBattery("Battery").locator("option:checked")).toHaveText("84 %");
    await expect(devices.mains()).toBeVisible();

    // A key and a soft key change nothing while the device is off (D3-CTL-024); the knob is the only power control (D3-PWR-001).
    await device.control("Charge").click();
    await device.control("Soft key 2").click();
    await expect(device.screen()).toHaveAttribute("data-powered", "false");
    await expect(devices.list().getByText("Connected · off", { exact: true })).toBeVisible();
  });

  test("D3-SET-001 D3-SET-004 D3-SET-200 D3-PWR-090 als-training opens in the settings editor of MonitorD3 against the real server, a lowered HR limit is saved as a custom profile and applied, and the ECG block shows 110 after the next switch-on", async ({
    page,
    serverControl,
  }) => {
    test.setTimeout(120_000);
    const started = await startSession(page, serverControl, true);
    await page.setViewportSize(PANEL_VIEWPORT);
    await new ControlPanelPage(page).open(
      started.created.sessionId,
      started.created.instructorToken,
    );
    // The page clock of a device page is the clock of the whole context: the panel must be live before a device opens.
    await expect(new ControlPanelPage(page).content()).toBeVisible();
    const device = await joinD3(page, started, "als-training");
    const devices = new DeviceTabPage(page);
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText("MonitorD3", { timeout: JOIN_TIMEOUT_MS });
    await device.turnTo("Monitor");
    await advanceInSteps(device, serverControl, SWITCH_ON_MS, STEP_MS);
    await expect(device.blockLimit("ecgBlock", "high")).toHaveText("120");

    const profileRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/setup-profiles")) {
        profileRequests.push(`${request.method()} ${request.url()} ${request.postData() ?? ""}`);
      }
    });
    const settings = new DeviceSettingsPage(page);
    await settings.openButton().click();
    await expect(settings.heading()).toBeVisible();
    await expect(settings.heading()).toContainText("MonitorD3");
    await expect(page.getByText("The profile could not be loaded.")).toHaveCount(0);
    // `als-training` exists in every model: the detail request names the model, so the editor gets the profile of MonitorD3.
    await settings.profileSelect().selectOption({ label: "ALS training" });
    await expect(page.getByText("The profile could not be loaded.")).toHaveCount(0);
    await expect(settings.summary()).toHaveText("No changes");
    await settings.openGroup("Alarms");
    const limit = settings.field("alarms.hr.adu.high");
    await limit.getByRole("button", { name: /^Value / }).click();
    const entry = limit.getByRole("textbox", { name: "Type a value" });
    await entry.fill("110");
    await entry.press("Enter");
    await expect(limit.getByRole("button", { name: /^Value / })).toHaveText("110");
    await expect(settings.summary()).toContainText("1 change");

    await settings.saveToProfile().click();
    await settings.saveAs("Night HR");
    await expect(settings.profileSelect().locator("option:checked")).toHaveText(
      "Night HR (custom)",
    );
    await expect(settings.summary()).toHaveText("No changes");
    await settings.saveAndApply().click();
    await expect(settings.heading()).toBeHidden();
    // The editor closed with the frame; the panel "Monitor" shows the pending profile (MX-94).
    await devices.openPanel();
    await expect(devices.controlledRow()).toContainText(/after power-on Night HR/u);
    // Every request of the editor names the model, so the profile is the one of MonitorD3.
    const named = profileRequests.filter((line) => line.includes("monitor-d3"));
    expect(named.some((line) => /^GET .*als-training/u.test(line))).toBe(true);
    expect(named.some((line) => line.startsWith("POST "))).toBe(true);
    const details = profileRequests.filter((line) =>
      /^GET \S*\/setup-profiles\/[^?\s]+/u.test(line),
    );
    expect(details.length).toBeGreaterThan(0);
    expect(details.every((line) => line.includes("deviceId=monitor-d3"))).toBe(true);
    // The profile is pending: the device in force keeps its limit until the next switch-on (D3-SET-001).
    await expect(device.blockLimit("ecgBlock", "high")).toHaveText("120");

    await device.turnTo("Off");
    await advanceInSteps(device, serverControl, SWITCH_OFF_MS, STEP_MS);
    await expect(device.powerState()).toHaveAttribute("data-powered", "false");
    await device.turnTo("Monitor");
    await advanceInSteps(device, serverControl, SWITCH_ON_MS, STEP_MS);
    await expect(device.blockLimit("ecgBlock", "high")).toHaveText("110");
    await expect(devices.controlledRow()).toContainText("Night HR");
    await expect(devices.controlledRow()).not.toContainText(/after power-on/u);
  });
});
