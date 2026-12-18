import { expect, test } from "../fixtures/test.js";
import { advanceTogether, openD3WithInstructor } from "../support/monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";

/** The start-up: the splash lasts 2.0 s, the lamp test 2 x 1.0 s (D3-PWR-010, D3-PWR-012). */
const BOOT_MS = 2000;

/** A time well away from the whole seconds of the clock, so a text read after it does not change under the test. */
const OFF_EDGE_MS = 400;

/** The time zone of the browser; the page opens at noon in UTC. */
const TIME_ZONE = "Europe/Prague";

/** The local date and time of the browser (D3-SCR-023, OQ-2403): the factory date format `yyyy-mm-dd`. */
const DATE_TIME_PATTERN = /^2026-01-01 13:00:\d\d$/u;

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

test.use({ timezoneId: TIME_ZONE });

test.describe("MonitorD3 screen journeys", () => {
  test("D3-SCR-006 D3-SCR-013 D3-SCR-014 D3-SCR-051 D3-SCR-057 D3-SCR-023 Monitor mode shows three waveform rows, the four parameter blocks and no window, the runtime, the local date and time and the two soft-key labels", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.part("top-row")).toBeVisible();
    for (const row of ["row-wave1", "row-wave2", "row-wave3"]) {
      await expect(device.part(row)).toHaveCount(1);
    }
    await expect(device.part("row-auxWave")).toHaveCount(0);
    for (const block of ["ecgBlock", "spo2Block", "prBlock", "co2Block", "nibpBlock"]) {
      await expect(device.part(`block-${block}`)).toHaveCount(1);
    }
    await expect(device.part("therapy-window")).toHaveCount(0);
    await expect(device.part("pacer-window")).toHaveCount(0);
    await expect(device.runtime()).toHaveText("00:02");
    await expect(device.dateTime()).toHaveText(DATE_TIME_PATTERN);
    await expect(device.softLabel(1)).toHaveText("Freeze");
    await expect(device.softLabel(2)).toHaveText("Trends");
    // D3-ALM-009, OQ-2476: `soft3` stays blank while the lamp test runs (2 s after the boot) ...
    await expect(device.softLabel(3)).toHaveText("");
    // ... and D3-ALM-160: from the end of the lamp test it is `Alarm Reset`.
    await advanceTogether(device, serverControl, 2000);
    await expect(device.softLabel(3)).toHaveText("Alarm Reset");
  });

  test("D3-SCR-015 D3-SCR-016 D3-SCR-017 D3-SCR-047 D3-SCR-048 Manual Defib with the factory profile shows the therapy window with the mode label and the ECG block, and no auxiliary row", async ({
    page,
    serverControl,
  }) => {
    const plain = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(plain.device, serverControl, "Manual Defib");
    await expect(plain.device.part("therapy-window")).toHaveCount(1);
    await expect(plain.device.part("window-text-mode")).toHaveText("Manual");
    await expect(plain.device.part("row-wave1")).toHaveCount(1);
    await expect(plain.device.part("row-wave2")).toHaveCount(0);
    await expect(plain.device.part("row-auxWave")).toHaveCount(0);
    await expect(plain.device.part("block-ecgBlock")).toHaveCount(1);
    await expect(plain.device.part("block-co2Block")).toHaveCount(0);
  });

  test("D3-SCR-015 D3-SCR-016 D3-SCR-048 AED with the als-training profile shows the therapy window labelled AED, the ECG row and the auxiliary CO2 row with its block", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "als-training");
    await switchOn(device, serverControl, "AED");
    await expect(device.part("therapy-window")).toHaveCount(1);
    await expect(device.part("window-text-mode")).toHaveText("AED");
    await expect(device.part("row-auxWave")).toHaveCount(1);
    await expect(device.part("block-co2Block")).toHaveCount(1);
    await expect(device.part("block-nibpBlock")).toHaveCount(0);
  });

  test("D3-SCR-018 D3-SCR-049 Pacer mode shows two waveform rows, the ECG block and the SpO2 and PR blocks of the pleth, and the pacer window", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Pacer");
    await expect(device.part("pacer-window")).toHaveCount(1);
    await expect(device.part("therapy-window")).toHaveCount(0);
    await expect(device.part("row-wave1")).toHaveCount(1);
    await expect(device.part("row-wave2")).toHaveCount(1);
    await expect(device.part("row-wave3")).toHaveCount(0);
    for (const block of ["ecgBlock", "spo2Block", "prBlock"]) {
      await expect(device.part(`block-${block}`)).toHaveCount(1);
    }
    await expect(device.part("block-co2Block")).toHaveCount(0);
  });

  test("D3-SCR-051 D3-SCR-023 D3-PWR-090 the runtime and the date and time change with the whole seconds, and a mode change keeps the runtime running", async ({
    page,
    serverControl,
  }) => {
    const { device } = await openD3WithInstructor(page, serverControl, "factory");
    await switchOn(device, serverControl, "Monitor");
    await expect(device.runtime()).toHaveText("00:02");
    const before = await device.dateTime().textContent();
    await advanceTogether(device, serverControl, 3000);
    await expect(device.runtime()).toHaveText("00:05");
    await expect(device.dateTime()).not.toHaveText(before ?? "");
    await device.turnTo("Manual Defib");
    await expect(device.part("therapy-window")).toHaveCount(1);
    await expect(device.runtime()).toHaveText("00:05");
    await advanceTogether(device, serverControl, 2000);
    await expect(device.runtime()).toHaveText("00:07");
  });
});
