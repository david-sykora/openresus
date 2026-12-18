import { expect, test } from "../fixtures/test.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { SINUS_RATE_BPM, VALUES_SETTLE_MS, startMonitoring } from "../support/monitoring-setup.js";

/** Time ON must be held to turn the device off in page milliseconds (L15-PWR-002). */
const OFF_HOLD_MS = 2_000;

/** Duration of the lamp test after ON in page milliseconds (L15-PWR-001). */
const LAMP_TEST_MS = 1_100;

/** The setup profile with channel 2 = SpO2 pleth and channel 3 = CO2 (L15-SET-201, OQ-276). */
const ALL_WAVEFORMS_PROFILE = "als-training";

test.describe("MonitorL15 shell on the device page", () => {
  test("L15-PWR-001 L15-PWR-011 boots through the white frame, the splash and the headers to the home screen", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await expect(device.screenFrame("off")).toBeVisible();
    await expect(device.led("on")).toHaveAttribute("data-lit", "false");

    await device.unlockAudio();
    await device.press("ON");
    // The ON LED and the lamp test light at once; one white frame follows for 0.1 s.
    await expect(device.led("on")).toHaveAttribute("data-lit", "true");
    await expect(device.led("cpr")).toHaveAttribute("data-lit", "true");
    await expect(device.screenFrame("white")).toBeVisible();

    await device.advance(110);
    await expect(device.screenFrame("splash")).toBeVisible();
    await expect(device.screen()).toContainText("Self Test in progress");

    // The lamp test ends after 1.1 s; the ON LED stays lit.
    await device.advance(LAMP_TEST_MS);
    await expect(device.led("cpr")).toHaveAttribute("data-lit", "false");
    await expect(device.led("on")).toHaveAttribute("data-lit", "true");

    // The splash shows until 7 s, then a frame of the area headers shows for 1 s with the service LED lit.
    await device.advance(5_700);
    await expect(device.screenFrame("splash")).toBeVisible();
    await device.advance(100);
    await expect(device.screenFrame("headers")).toBeVisible();
    await expect(device.led("service")).toHaveAttribute("data-lit", "true");

    await device.advance(900);
    await expect(device.screenFrame("headers")).toBeVisible();
    await device.advance(100);
    await expect(device.screenFrame("home")).toBeVisible();
    await expect(device.led("service")).toHaveAttribute("data-lit", "false");
    await expect(device.leadLabel()).toHaveText("II x1.0");
  });

  test("L15-SND-005 hides the sound hint after the first click", async ({ page, session }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await expect(device.audioHint()).toBeVisible();
    await device.unlockAudio();
    await expect(device.audioHint()).toBeHidden();
  });

  test("L15-PWR-002 ignores a short press of ON and turns the device off after a hold of 2 s", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();

    await device.hold("ON", OFF_HOLD_MS / 2);
    await expect(device.screenFrame("home")).toBeVisible();
    await expect(device.led("on")).toHaveAttribute("data-lit", "true");

    await device.hold("ON", OFF_HOLD_MS);
    await expect(device.screenFrame("off")).toBeVisible();
    await expect(device.led("on")).toHaveAttribute("data-lit", "false");
  });

  test("L15-PWR-012 turns the device off when ON is held for 2 s during the self-test", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.unlockAudio();
    await device.press("ON");
    await device.advance(2_000);
    await expect(device.screenFrame("splash")).toBeVisible();

    await device.hold("ON", OFF_HOLD_MS);
    await expect(device.screenFrame("off")).toBeVisible();
    await expect(device.led("on")).toHaveAttribute("data-lit", "false");
  });

  test("L15-SCR-087 shows only the HR area, with no value, before the instructor attaches anything", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect(device.area("hr")).toBeVisible();
    await expect(device.area("spo2")).toHaveCount(0);
    await expect(device.area("co2")).toHaveCount(0);
    await expect(device.channelCanvases()).toHaveCount(1);
  });

  test("L15-ECG-007 L15-SPO-007 L15-CO2-001 L15-CO2-003 shows HR 80 and the three waveforms after the instructor attached the sensors", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode, ALL_WAVEFORMS_PROFILE);
    await device.boot();
    await startMonitoring(session.instructor);

    // The CO2 monitor initialises first: dashes for the value and the rate (L15-CO2-001).
    await device.advance(2_000);
    await expect(device.area("co2")).toBeVisible();
    await expect(device.co2Rate()).toHaveText("--RR");
    await expect(device.screen()).toContainText("CO2 Initializing");

    await device.advance(VALUES_SETTLE_MS);
    await expect(device.area("hr")).toContainText(String(SINUS_RATE_BPM));
    await expect(device.co2Rate()).toHaveText(/^[1-9]\d*RR$/);
    await expect(device.screen()).not.toContainText("CO2 Initializing");

    await expect(device.channelCanvases()).toHaveCount(3);
    for (const canvas of await device.channelCanvases().all()) {
      expect(await device.tracePixels(canvas)).toBeGreaterThan(0);
    }
  });

  test("L15-ECG-002 L15-ECG-003 L15-ECG-014 changes the lead label with LEAD and the size label with SIZE", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect(device.leadLabel()).toHaveText("II x1.0");

    // The first LEAD press switches channel 1 to Paddles at once; the Lead menu opens 0.1 s later.
    await device.press("LEAD");
    await device.advance(110);
    await expect(device.listMenu()).toBeVisible();
    await expect(device.listMenuCurrent()).toHaveText("Paddles");
    // A further press selects the next lead down the list; a dial press closes the menu.
    await device.press("LEAD");
    await expect(device.listMenuCurrent()).toHaveText("I");
    await device.pressDial();
    await expect(device.listMenu()).toBeHidden();
    await expect(device.leadLabel()).toHaveText("I x1.0");

    // The first SIZE press opens the menu without changing the size; the next one selects the next larger size.
    await device.press("SIZE");
    await device.advance(110);
    await expect(device.listMenuCurrent()).toHaveText("1.0");
    await device.press("SIZE");
    await expect(device.listMenuCurrent()).toHaveText("1.5");
    await device.pressDial();
    await expect(device.listMenu()).toBeHidden();
    await expect(device.leadLabel()).toHaveText("I x1.5");
  });
});
