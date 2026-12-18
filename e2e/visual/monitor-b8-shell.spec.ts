import { expect, test } from "../fixtures/test.js";
import { openDevice } from "../support/monitor-b8-steps.js";
import { expectScreenshot, requireVisualContainer } from "./visual-support.js";

/** The device prefix of the baseline files. */
const PREFIX = "monitor-b8";

test.beforeEach(() => {
  requireVisualContainer();
});

test("B8-CTL-001 B8-CTL-002 B8-CTL-003 B8-CTL-004 B8-CTL-005 B8-CTL-006 B8-PWR-031 B8-CTL-051 monitor-b8-standby baseline: the whole art centred on the stage at full height, the glass black, the mains indicator lit and the power indicator and both alarm light parts dark, no screen content", async ({
  page,
  serverControl,
}) => {
  const device = await openDevice(page, serverControl);
  await expect(device.art()).toBeVisible();
  await expect(device.screen()).toHaveAttribute("data-powered", "false");
  await device.unlockAudio();
  await expectScreenshot(page, "standby", PREFIX);
});
