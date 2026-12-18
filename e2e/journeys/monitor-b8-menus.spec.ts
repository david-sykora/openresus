import { expect, test } from "../fixtures/test.js";
import { openMainScreen } from "../support/monitor-b8-visual.js";

import type { StagePoint } from "../pages/monitor-b8.page.js";

/** The middle of the keys of the main menu bar and of the places of the screen, in logical px (B8-SCR-049 to B8-SCR-061, B8-SCR-021). */
const KEYS = {
  home: { x: 55, y: 988 },
  alarmsSetup: { x: 158, y: 988 },
  monitorSetup: { x: 268, y: 988 },
  procedures: { x: 379, y: 988 },
  dataPages: { x: 483, y: 988 },
  nibpStart: { x: 914, y: 988 },
} as const;

const HR_WINDOW: StagePoint = { x: 1119, y: 214 };
const SPO2_WINDOW: StagePoint = { x: 1119, y: 426 };
const TEMPERATURE_WINDOW: StagePoint = { x: 801, y: 851 };

/** The middle of the buttons of Monitor Setup: the left column x 72, rows 0 to 6 with tabs (B8-OPT-021), and the second tab. */
const COLORS_BUTTON: StagePoint = { x: 151, y: 329 };
const DEFAULTS_TAB: StagePoint = { x: 243, y: 174 };

/** The middle of the disabled buttons `Catheter Insertion` and `Wedge` of Procedures, rows 1 and 2 without tabs (B8-OPT-053). */
const CATHETER_BUTTON: StagePoint = { x: 151, y: 345 };
const WEDGE_BUTTON: StagePoint = { x: 151, y: 422 };

test.describe("MonitorB8 menu journeys", () => {
  test("B8-SCR-051 B8-OPT-020 B8-OPT-022 B8-OPT-024 B8-SCR-084 B8-SCR-077 B8-SCR-089 Monitor Setup opens by touch with the focus on Screen Setup, the tab changes, a leaf shows the notice and keeps the panel, and Home closes it with the focus on the patient box", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.touchScreenAt(KEYS.monitorSetup);
    await expect(device.panel()).toHaveAttribute("data-menu", "monitorSetup");
    await expect(device.panelTitle()).toHaveText("Monitor Setup");
    await expect(device.panelTabs()).toHaveCount(2);
    await expect(device.panelTabs().first()).toHaveAttribute("data-selected", "true");
    await expect(device.panelControl("screenSetup")).toHaveAttribute("data-focused", "true");
    await expect(device.panelExit()).toHaveAttribute("data-exit", "close");
    // The waveform area is x 642..958 while the panel is open: 317 px wide (B8-SCR-052, B8-SCR-033).
    await expect(device.sweepCanvases().first()).toHaveCSS("width", "317px");

    await device.touchScreenAt(DEFAULTS_TAB);
    await expect(device.panelTabs().nth(1)).toHaveAttribute("data-selected", "true");
    await expect(device.panelControl("defaultSetup")).toHaveAttribute("data-focused", "true");
    await device.touchScreenAt({ x: 85, y: 174 });
    await expect(device.panelControl("screenSetup")).toHaveAttribute("data-focused", "true");

    await device.touchScreenAt(COLORS_BUTTON);
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.messageBoxes().first()).toContainText("Implemented");
    await expect(device.panel()).toHaveAttribute("data-menu", "monitorSetup");
    await expect(device.panelControl("colors")).toHaveAttribute("data-focused", "true");

    await device.touchScreenAt(KEYS.home);
    await expect(device.panel()).toHaveCount(0);
    await expect(device.patientBox()).toHaveAttribute("data-focused", "true");
    await expect(device.sweepCanvases().first()).toHaveCSS("width", "959px");
  });

  test("B8-CTL-032 B8-CTL-035 B8-CTL-036 B8-SCR-082 B8-SCR-088 B8-SCR-083 the keyboard turns the knob and presses it: the arrows move the focus over the main screen and inside a panel, Enter acts, Escape closes", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.focusStage();
    await page.keyboard.press("ArrowDown");
    await expect(device.patientBox()).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("ArrowRight");
    await expect(device.window("hr")).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("Enter");
    await expect(device.panel()).toHaveAttribute("data-menu", "ecg");
    await expect(device.panelTabs()).toHaveCount(8);
    await expect(device.panelControl("vaLeadPosition")).toHaveAttribute("data-focused", "true");

    await page.keyboard.press("Escape");
    await expect(device.panel()).toHaveCount(0);
    await expect(device.patientBox()).toHaveAttribute("data-focused", "true");

    await page.keyboard.press("ArrowUp");
    await expect(device.menuKey("audioPause")).toHaveAttribute("data-focused", "true");
    for (let step = 0; step < 9; step += 1) {
      await page.keyboard.press("ArrowUp");
    }
    await expect(device.menuKey("monitorSetup")).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("Enter");
    await expect(device.panel()).toHaveAttribute("data-menu", "monitorSetup");
    await expect(device.panelControl("screenSetup")).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("ArrowDown");
    await expect(device.panelControl("colors")).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("Enter");
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.panelControl("colors")).toHaveAttribute("data-focused", "true");

    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(device.panelTabs().nth(1)).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("ArrowUp");
    await expect(device.panelTabs().first()).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("ArrowUp");
    await expect(device.panelExit()).toHaveAttribute("data-focused", "true");
    await page.keyboard.press("Enter");
    await expect(device.panel()).toHaveCount(0);
    await expect(device.patientBox()).toHaveAttribute("data-focused", "true");
  });

  test("B8-OPT-050 B8-OPT-051 B8-OPT-053 B8-SCR-075 Procedures opens without tabs and with the focus on Cardiac Output; Catheter Insertion and Wedge are disabled, take no touch and show no notice, and the knob skips them", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.touchScreenAt(KEYS.procedures);
    await expect(device.panel()).toHaveAttribute("data-menu", "procedures");
    await expect(device.panelTitle()).toHaveText("Procedures");
    await expect(device.panelTabs()).toHaveCount(0);
    await expect(device.panelControl("cardiacOutput")).toHaveAttribute("data-focused", "true");
    await expect(device.panelControl("catheterInsertion")).toHaveAttribute("data-enabled", "false");
    await expect(device.panelControl("wedge")).toHaveAttribute("data-enabled", "false");

    await device.touchScreenAt(CATHETER_BUTTON);
    await device.touchScreenAt(WEDGE_BUTTON);
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.panelControl("cardiacOutput")).toHaveAttribute("data-focused", "true");

    await device.focusStage();
    await page.keyboard.press("ArrowDown");
    await expect(device.panelControl("twelveLeadAnalysis")).toHaveAttribute("data-focused", "true");
    await device.touchScreenAt({ x: 151, y: 577 });
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.panel()).toHaveAttribute("data-menu", "procedures");
  });

  test("B8-SCR-044 B8-SCR-090 B8-ECG-050 B8-SPO-020 B8-OPT-060 a parameter window opens the shell of its menu, another window and the Monitor Setup key replace it, and ST in the ECG menu shows the notice", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.touchScreenAt(HR_WINDOW);
    await expect(device.panel()).toHaveAttribute("data-menu", "ecg");
    await expect(device.panelTitle()).toHaveText("ECG");
    await expect(device.panelTabs()).toHaveCount(8);

    await device.touchScreenAt({ x: 243, y: 174 });
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.panel()).toHaveAttribute("data-menu", "ecg");
    await expect(device.panelTabs().first()).toHaveAttribute("data-selected", "true");

    await device.touchScreenAt(SPO2_WINDOW);
    await expect(device.panel()).toHaveAttribute("data-menu", "spo2");
    await expect(device.panelTitle()).toHaveText("SpO2");
    await device.touchScreenAt(TEMPERATURE_WINDOW);
    await expect(device.panel()).toHaveAttribute("data-menu", "temperature");

    await device.touchScreenAt(KEYS.monitorSetup);
    await expect(device.panel()).toHaveAttribute("data-menu", "monitorSetup");
    await expect(device.panelControl("screenSetup")).toHaveAttribute("data-focused", "true");
    await device.touchScreenAt(KEYS.monitorSetup);
    await expect(device.panel()).toHaveAttribute("data-menu", "monitorSetup");
    await expect(device.panelControl("screenSetup")).toHaveAttribute("data-focused", "false");
    await expect(device.menuKey("monitorSetup")).toHaveAttribute("data-focused", "true");
  });

  test("B8-OPT-010 B8-OPT-017 B8-SCR-090 the Data & Pages key shows the notice with and without an open panel, which stays; the NIBP key and the Alarms Setup key never show it", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.touchScreenAt(KEYS.dataPages);
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.menuKey("dataPages")).toHaveAttribute("data-focused", "true");
    await expect(device.panel()).toHaveCount(0);
    await device.advance(3000);
    await expect(device.messageBoxes()).toHaveCount(0);

    await device.touchScreenAt(KEYS.nibpStart);
    await expect(device.messageBoxes()).toHaveCount(0);
    await device.touchScreenAt(KEYS.alarmsSetup);
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.panel()).toHaveAttribute("data-menu", "alarmsSetup");
    await expect(device.panelTabs()).toHaveCount(5);
    await device.touchScreenAt(KEYS.dataPages);
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.panel()).toHaveAttribute("data-menu", "alarmsSetup");
  });
});
