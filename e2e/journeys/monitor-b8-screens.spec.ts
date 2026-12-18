import { expect, test } from "../fixtures/test.js";
import { openMainScreen } from "../support/monitor-b8-visual.js";

/** The middle of the patient box and of the time box of the screen in logical px (B8-SCR-021). */
const PATIENT_BOX = { x: 1046, y: 55 } as const;
const TIME_BOX = { x: 1206, y: 55 } as const;

/** Places that take no touch: a waveform field, an empty part of the alarm area, an empty lower slot (B8-SCR-020, B8-SCR-036, B8-SCR-044). */
const DEAD_PLACES = [
  { x: 400, y: 150 },
  { x: 400, y: 640 },
  { x: 700, y: 56 },
  { x: 160, y: 851 },
] as const;

/** The Not Implemented notice stays 3.0 s (B8-OPT-003). */
const NOTICE_MS = 3000;

test.describe("MonitorB8 normal screen journeys", () => {
  test("B8-PWR-017 B8-SET-011 B8-SCR-006 B8-SCR-011 B8-SCR-012 B8-SCR-022 B8-SCR-023 B8-SCR-095 after the start-up the normal screen shows the profile name and the time, four fields with their sweeps and five windows with dashes", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "factory");
    await expect(device.screen()).toHaveAttribute("data-screen", "main");
    await expect(device.patientLine(4)).toHaveText("Adult ICU");
    await expect(device.timeText()).toHaveText(/^\d{1,2}:\d{2}$/u);
    await expect(device.sweepCanvases()).toHaveCount(4);
    for (const id of ["hr", "spo2", "co2", "temp", "nibp"]) {
      await expect(device.window(id)).toBeVisible();
    }
    await expect(device.window("hr").getByTestId("window-value")).toHaveText("---");
    await expect(device.window("spo2").getByTestId("window-pulse-rate")).toHaveText("PR --- /min");
    await expect(device.window("co2").getByTestId("window-fi")).toHaveText("Fi ---");
    await expect(device.window("temp").getByTestId("window-value")).toHaveText("---");
    await expect(device.window("nibp").getByTestId("window-nibp-primary")).toHaveText("---/---");
    await expect(device.messageBoxes()).toHaveCount(0);
  });

  test("B8-SCR-024 B8-SCR-023 the colon of the time shows for half a second and hides for the other half, and the digits stay", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
    const digits = await device.timeText().textContent();
    // The capture time puts the clock 250 ms into the shown half: 250 ms later it is in the hidden half.
    await device.advance(250 + 100);
    await expect(device.timeText()).toHaveAttribute("data-colon", "hidden");
    await expect(device.timeText()).toHaveText(digits ?? "");
    await device.advance(500);
    await expect(device.timeText()).toHaveAttribute("data-colon", "shown");
  });

  test("B8-SCR-026 B8-OPT-001 B8-SCR-032 touching the patient box and then the time box shows the Not Implemented notice for 3.0 s with the focus outline on the box, and the sweeps keep running", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.touchScreenAt(PATIENT_BOX);
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.messageBoxes().first()).toContainText("Not");
    await expect(device.messageBoxes().first()).toContainText("Implemented");
    await expect(device.focusOutlines()).toHaveCount(1);
    await expect(device.patientBox()).toHaveAttribute("data-focused", "true");
    await device.advance(NOTICE_MS - 1);
    await expect(device.messageBoxes()).toHaveCount(1);
    await device.advance(1);
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.patientBox()).toHaveAttribute("data-focused", "true");

    await device.touchScreenAt(TIME_BOX);
    await expect(device.messageBoxes()).toHaveCount(1);
    await expect(device.timeBox()).toHaveAttribute("data-focused", "true");
    await expect(device.patientBox()).toHaveAttribute("data-focused", "false");
    await expect(device.sweepCanvases()).toHaveCount(4);
  });

  test("B8-SCR-020 B8-SCR-036 B8-SCR-044 B8-OPT-009 touching a waveform field, an empty part of the alarm area, an empty lower slot or the notice box itself does nothing", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    for (const place of DEAD_PLACES) {
      await device.touchScreenAt(place);
    }
    await expect(device.messageBoxes()).toHaveCount(0);
    await expect(device.focusOutlines()).toHaveCount(0);
    await device.touchScreenAt(PATIENT_BOX);
    await expect(device.messageBoxes()).toHaveCount(1);
    await device.advance(1000);
    // The notice box is box 1, x 165..316: a touch on it has no effect and does not restart its 3.0 s.
    await device.touchScreenAt({ x: 240, y: 56 });
    await device.advance(NOTICE_MS - 1000);
    await expect(device.messageBoxes()).toHaveCount(0);
  });

  test("B8-SCR-044 B8-SCR-088 touching a parameter window opens the shell of its menu in place of the previous one, and a knob press on the focused tab shows no notice", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openMainScreen(page, serverControl, "alarm-training");
    await device.touchScreenAt({ x: 1119, y: 214 });
    await expect(device.panel()).toHaveAttribute("data-menu", "ecg");
    await expect(device.window("hr")).toHaveAttribute("data-focused", "false");
    await device.touchScreenAt({ x: 801, y: 851 });
    await expect(device.panel()).toHaveAttribute("data-menu", "temperature");
    await expect(device.messageBoxes()).toHaveCount(0);
    await device.knob().click();
    await expect(device.messageBoxes()).toHaveCount(0);
  });
});
