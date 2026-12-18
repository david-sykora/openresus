import { expect, test } from "../fixtures/test.js";
import { openD3Device } from "../support/monitor-d3-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-d3";

test.beforeEach(() => {
  requireVisualContainer();
});

test("D3-CTL-001 D3-CTL-002 D3-CTL-003 D3-CTL-004 D3-CTL-005 D3-CTL-006 monitor-d3-off baseline: the whole art centred on the stage at full height, the glass black, the knob pointer at Off, every indicator unlit, the lamp lens off-white, no screen content", async ({
  page,
  serverControl,
}) => {
  const device = await openD3Device(page, serverControl);
  await expect(device.art()).toBeVisible();
  await expect(device.screen()).toHaveAttribute("data-powered", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "off", PREFIX);
});
