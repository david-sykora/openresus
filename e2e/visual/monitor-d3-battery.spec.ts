import { expect, test } from "../fixtures/test.js";
import { setMains } from "../support/monitor-b8-steps.js";
import { advanceTogether, setD3Battery } from "../support/monitor-d3-steps.js";
import { openMonitored } from "../support/monitor-d3-visual.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

/**
 * The time after the turn at which the main screen shows and the power condition is set: 4.6 s, past
 * the start-up (2.0 s) and the lamp test (2 x 1.0 s). The condition reaches the machine at that
 * paused instant, so the red lamp of the depleted battery starts its 250 ms lit phase there.
 */
const SET_MS = 4600;

/**
 * The capture follows 125 ms later, at 4.725 s: 125 ms from the start and from the end of the lit
 * phase of the high lamp (250 ms on, 250 ms off), 275 ms from the whole second of the runtime at
 * 5.0 s and 225 ms from the edge of the date and time at 4.5 s (the turn is at
 * 12:00:00.5); no beat is drawn, since the HR shows from 10 s.
 */
const FOLLOW_MS = 125;

test.beforeEach(() => {
  requireVisualContainer();
});

test("D3-PWR-045 D3-PWR-046 D3-PWR-050 monitor-d3-depleted baseline: mains off and a battery of 2 %: the dialog Battery Depleted! without buttons, centred over the main screen, the main screen under it", async ({
  page,
  serverControl,
}) => {
  const { device, instructor } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    SET_MS,
    { sensors: true },
  );
  await setMains(instructor, false);
  await setD3Battery(instructor, 2);
  await advanceTogether(device, serverControl, FOLLOW_MS);
  await expect(device.dialog()).toContainText("Battery Depleted!");
  await expect(device.dialog()).toHaveAttribute("data-password", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "depleted", PREFIX);
});

test("D3-PWR-030 D3-PWR-031 D3-PWR-094 monitor-d3-no-power baseline: mains off and no battery while on: the screen dark, the knob still at Monitor, the lamp and the four indicators unlit", async ({
  page,
  serverControl,
}) => {
  const { device, instructor } = await openMonitored(
    page,
    serverControl,
    "als-training",
    "Monitor",
    SET_MS,
    { sensors: true },
  );
  await setMains(instructor, false);
  await setD3Battery(instructor, "absent");
  await advanceTogether(device, serverControl, FOLLOW_MS);
  await expect(device.powerState()).toHaveAttribute("data-power-state", "noPower");
  await expect(device.powerState()).toHaveAttribute("data-screen", "dark");
  await expect(device.knobCap()).toHaveAttribute("data-position", "monitor");
  for (const id of ["alarmLamp", "ledAc", "ledBattery", "ledOk"]) {
    await expect(device.lamp(id)).toHaveAttribute("data-lit", "false");
  }
  await device.unlockAudio();
  await expectScreenshot(page, "no-power", PREFIX);
});
