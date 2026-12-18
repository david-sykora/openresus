import { expect, test } from "../fixtures/test.js";
import { DevInstructorPage } from "../pages/dev-instructor.page.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";
import { SINUS_RATE_BPM, VALUES_SETTLE_MS } from "../support/monitoring-setup.js";

import type { ServerControl } from "../support/server-control.js";

/** Period of the patient tick of the session server in milliseconds; a command takes effect on the next one. */
const TICK_MS = 250;

/** Lets the server tick after a command, so the changed patient reaches the pages. */
async function tick(control: ServerControl): Promise<void> {
  await control.advanceClock(TICK_MS);
}

test.describe("developer instructor page", () => {
  test("drives a MonitorL15 as the instructor of the session", async ({
    page,
    context,
    session,
    serverControl,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect(device.area("spo2")).toHaveCount(0);

    const instructorPage = await context.newPage();
    const instructor = new DevInstructorPage(instructorPage);
    await instructor.open(session.sessionId, session.instructorToken);
    // The lists come from the server; the rhythm is chosen from them.
    await expect(instructor.rhythmList().locator("option", { hasText: /^sinus$/ })).toHaveCount(1);
    await expect(instructor.presetList().locator("option")).not.toHaveCount(0);

    // Attach the ECG leads and the SpO2 probe, and set the sinus rhythm.
    await instructor.send("Attach ECG leads", "setAttachment");
    await instructor.send("Attach SpO2 probe", "setAttachment");
    await instructor.rhythmList().selectOption("sinus");
    await instructor.send("Set rhythm", "setRhythm");
    await tick(serverControl);
    // The buttons follow the snapshots of the server.
    await expect(instructor.button("Detach ECG leads")).toBeVisible();
    await expect(instructor.button("Detach SpO2 probe")).toBeVisible();

    await device.advance(VALUES_SETTLE_MS);
    await expect(device.area("hr")).toContainText(String(SINUS_RATE_BPM));
    await expect(device.area("spo2")).toBeVisible();

    // CPR toggles with the patient flag.
    await instructor.send("Start CPR", "setFlags");
    await tick(serverControl);
    await expect(instructor.button("Stop CPR")).toBeVisible();

    // Detaching the ECG leads takes the ECG away from the device.
    await instructor.send("Detach ECG leads", "setAttachment");
    await tick(serverControl);
    await expect(instructor.button("Attach ECG leads")).toBeVisible();
    await device.advance(3_000);
    await expect(device.screen()).toContainText("Connect ECG Leads");
  });

  test("shows an error and no buttons when the address has no token", async ({ page, session }) => {
    await page.goto(`/dev/instructor/${session.sessionId}`);
    await expect(page.getByRole("alert")).toContainText("needs a training ID and a token");
    await expect(page.getByRole("button")).toHaveCount(0);
  });
});
