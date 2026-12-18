import { expect, test } from "../fixtures/test.js";
import { MonitorL15Page } from "../pages/monitor-l15.page.js";

/** The English text of the page when the instructor removed its device. */
const REMOVED_MESSAGE = "This device was removed from the training by the instructor.";

test.describe("removing a device from the session", () => {
  test("replaces a running device page by the removal message and does not join again", async ({
    page,
    session,
  }) => {
    const device = new MonitorL15Page(page);
    await device.open(session.sessionCode);
    await device.boot();
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeDefined();
    const removed = session.instructor.deviceInstanceId();
    if (removed === undefined) {
      throw new Error("The server did not list the device of the page.");
    }

    await session.instructor.command({ type: "removeDevice", deviceInstanceId: removed });

    await expect(device.failureMessage()).toHaveText(REMOVED_MESSAGE);
    await expect(device.screen()).toBeHidden();
    // The server lists no device, and the page did not join again as a new instance.
    await expect.poll(() => session.instructor.deviceInstanceId()).toBeUndefined();
    expect(session.instructor.eventsOfType("removeDevice")).toHaveLength(1);
  });
});
