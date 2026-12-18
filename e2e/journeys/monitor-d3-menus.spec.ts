import { expect, test } from "../fixtures/test.js";
import { advanceTogether, openD3WithInstructor } from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";

/** The start-up: the splash lasts 2.0 s, the lamp test 2 x 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;

/** A time well away from the whole seconds of the clock. */
const OFF_EDGE_MS = 400;

/** The notice lasts 3.0 s from its last trigger (D3-OPT-003). */
const NOTICE_MS = 3000;

type ServerControl = Parameters<typeof advanceTogether>[1];

/** Switches on into a mode by a click on its label and runs past the start-up. */
async function switchOn(
  device: MonitorD3Page,
  serverControl: ServerControl,
  label: string,
): Promise<void> {
  await device.turnTo(label);
  await advanceTogether(device, serverControl, BOOT_MS + OFF_EDGE_MS);
  await expect(device.powerState()).toHaveAttribute("data-screen", "main");
}

test.describe("MonitorD3 menu journeys", () => {
  test("D3-OPT-030 D3-OPT-031 D3-OPT-033 D3-OPT-034 D3-OPT-035 D3-OPT-038 D3-OPT-050 D3-SCR-071 D3-SCR-072 D3-SCR-074 NI04 MN12 MN13 MN19 MN20 the Menu key opens Main Menu, the knob reaches Others, Brightness changes the overlay, a Not Implemented leaf shows the notice and the panel stays, Previous Menu and Exit", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.cursor()).toHaveAttribute("data-cursor", "category");
    await device.pressKey("Menu");
    await expect(device.panel()).toHaveAttribute("data-menu", "main");
    await expect(device.panelItem("alarmSetup")).toHaveAttribute("data-focused", "true");
    await expect(device.cursor()).toHaveCount(0);
    await device.turnKnob(3);
    await expect(device.panelItem("others")).toHaveAttribute("data-focused", "true");
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "others");
    await expect(device.panelItem("configuration")).toHaveAttribute("data-focused", "true");
    await device.turnKnob(7);
    await expect(device.panelItem("brightness")).toHaveAttribute("data-focused", "true");
    await expect(device.brightnessOverlay()).toHaveAttribute("data-level", "8");
    await device.pressKnob();
    await device.turnKnob(1);
    await expect(device.brightnessOverlay()).toHaveAttribute("data-level", "9");
    await device.pressKnob();
    await device.turnKnob(4);
    await expect(device.panelItem("configuration")).toHaveAttribute("data-focused", "true");
    await device.pressKnob();
    await expect(device.prompt()).toHaveText("Not Implemented");
    await expect(device.panel()).toHaveAttribute("data-menu", "others");
    await expect(device.panelItem("configuration")).toHaveAttribute("data-focused", "true");
    await device.turnKnob(-2);
    await device.pressKnob();
    await expect(device.panel()).toHaveAttribute("data-menu", "main");
    await expect(device.panelItem("others")).toHaveAttribute("data-focused", "true");
    await device.turnKnob(3);
    await device.pressKnob();
    await expect(device.panel()).toHaveCount(0);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "category");
  });

  test("D3-OPT-046 D3-SCR-078 MN22 MN27 High Contrast switches the palette, closes the panel and the item then reads Full Color; Full Color switches back", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.pressKey("Menu");
    await device.turnKnob(5);
    await expect(device.panelItem("palette")).toContainText("High Contrast");
    await device.pressKnob();
    await expect(device.screen()).toHaveAttribute("data-palette", "highContrast");
    await expect(device.panel()).toHaveCount(0);
    await expect(device.cursor()).toHaveCount(1);
    await device.pressKey("Menu");
    await device.turnKnob(5);
    await expect(device.panelItem("palette")).toContainText("Full Color");
    await device.pressKnob();
    await expect(device.screen()).toHaveAttribute("data-palette", "fullColour");
  });

  test("D3-OPT-012 D3-OPT-014 D3-OPT-003 NI01 NI03 NI07 Freeze and the focused date and time show the notice, which goes after 3.0 s", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.pressKey("Soft key 1");
    await expect(device.prompt()).toHaveText("Not Implemented");
    await expect(device.softLabel(1)).toHaveText("Freeze");
    await advanceTogether(device, serverControl, NOTICE_MS);
    // The prompt area shows what applies then: the CO2 start-up (D3-CO2-002, D3-MSG-004).
    await expect(device.prompt()).toHaveText("CO2 Startup");
    await device.turnKnob(1);
    await expect(device.cursor()).toHaveAttribute("data-cursor", "dateTime");
    await device.pressKnob();
    await expect(device.prompt()).toHaveText("Not Implemented");
  });

  test("D3-EVT-001 D3-EVT-004 D3-EVT-007 D3-EVT-008 KN02 KN04 the Event key opens Mark Event, B Adrenalin marks the event: eventMarked is in the instructor's run record and the prompt shows the mark", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await device.pressKey("Event");
    await expect(device.panel()).toHaveAttribute("data-menu", "markEvent");
    await expect(device.panelItem("generic")).toHaveAttribute("data-focused", "true");
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.panel()).toHaveCount(0);
    await expect(device.prompt()).toHaveText(/^Adrenalin \d\d:\d\d:\d\d$/u);
    await expect
      .poll(() => instructor.eventsOfType("eventMarked").map((entry) => entry.payload.eventKey))
      .toEqual(["adrenalin"]);
  });

  test("D3-EVT-006 KN06 in AED mode the Event key marks Generic at once, without a menu", async ({
    page,
    serverControl,
  }) => {
    const { device, instructor } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "AED");
    await device.pressKey("Event");
    await expect(device.panel()).toHaveCount(0);
    await expect(device.prompt()).toHaveText(/^Generic \d\d:\d\d:\d\d$/u);
    await expect
      .poll(() => instructor.eventsOfType("eventMarked").map((entry) => entry.payload.eventKey))
      .toEqual(["generic"]);
  });

  test("D3-PWR-073 D3-PWR-074 D3-SET-052 PW24 with the aed-training profile the knob to Manual Defib asks for the password: a wrong one empties the field, 0000 enters Manual Defib", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "aed-training");
    await switchOn(device, serverControl, "Monitor");
    await device.turnTo("Manual Defib");
    await expect(device.dialog()).toHaveAttribute("data-password", "true");
    await expect(device.mainScreen()).toHaveAttribute("data-mode", "monitor");
    await device.turnKnob(1);
    await device.pressKnob();
    await expect(device.passwordStars()).toHaveText("*");
    await device.turnKnob(10);
    await device.pressKnob();
    await expect(device.passwordStars()).toHaveText("");
    await expect(device.dialog()).toHaveCount(1);
    await device.turnKnob(2);
    for (let digit = 0; digit < 4; digit += 1) {
      await device.pressKnob();
    }
    await expect(device.passwordStars()).toHaveText("****");
    await device.turnKnob(-2);
    await device.pressKnob();
    await expect(device.dialog()).toHaveCount(0);
    await expect(device.mainScreen()).toHaveAttribute("data-mode", "manual");
  });
});
