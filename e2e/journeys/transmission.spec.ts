import { expect, test } from "../fixtures/test.js";
import { ControlPanelPage } from "../pages/control-panel.page.js";
import { DebriefingPage } from "../pages/debriefing.page.js";
import { expectRowsInOrder } from "../support/journey-steps.js";
import { PANEL_VIEWPORT, startSession } from "../support/monitor-c3-journey-steps.js";
import { acquireOnBoth, bootPair, joinPair } from "../support/twelve-lead-lockstep.js";

/** The send phases of MonitorL15 in milliseconds: 2 s, 3 s and 5 s (L15-REP-021). */
const L15_ATTEMPT_MS = 2000;
const L15_CONNECT_MS = 3000;
const L15_SEND_MS = 5000;

/** The send phases of MonitorC3: 3 s and 5 s (C3-TX-007). */
const C3_CONNECT_MS = 3000;
const C3_SEND_MS = 5000;

test.describe("transmitting a 12-lead from both models in one session", () => {
  test("L15-REP-020 L15-REP-021 L15-L12-011 C3-TX-001 C3-TX-002 C3-TX-007 C3-TX-009 C3-TX-010 both monitors send the 12-lead to the site of the profile and the run record has one row each", async ({
    page,
    context,
    serverControl,
  }) => {
    test.setTimeout(240_000);
    const started = await startSession(page, serverControl);
    const pair = await joinPair(context, started, serverControl);
    await bootPair(pair, started);
    await acquireOnBoth(pair);

    // MonitorL15: TRANSMIT opens the Transmit menu (not the Not Implemented panel), Send runs the phases.
    await pair.l15View.closeButton().click();
    await pair.l15.press("TRANSMIT");
    await expect(pair.l15.menuPanel()).toContainText("Transmit");
    await expect(pair.l15.menuPanel()).toContainText("Send");
    await expect(pair.l15.menuPanel()).not.toContainText("Not Implemented");
    await pair.l15.pressDial();
    await expect(pair.l15.messageArea()).toContainText("Attempting to Transmit");
    await pair.l15.advance(L15_ATTEMPT_MS);
    await expect(pair.l15.messageArea()).toContainText("Connecting to Site 1");
    await pair.l15.advance(L15_CONNECT_MS);
    // The message area has two rows; the SpO2 alarm of the sensorless patient is more urgent than "Transmitting to Site 1" (L15-MSG-003, OQ-110).
    await expect(pair.l15.messageArea()).toContainText("0% Transmitted");
    await pair.l15.advance(L15_SEND_MS);
    await expect(pair.l15.messageArea()).toContainText("Transmission Completed");

    // MonitorC3: Send opens the destination dialog, OK sends.
    await pair.c3.press("Softkey 4");
    await expect(pair.c3.ecg12DestinationDialog()).toBeVisible();
    await expect(pair.c3.ecg12DestinationRows()).toHaveCount(1);
    await pair.c3.press("Softkey 6");
    await expect(pair.c3.ecg12DestinationDialog()).toHaveCount(0);
    await expect(pair.c3.transmissionSymbol()).toHaveAttribute("data-phase", "connecting");
    await pair.c3.advance(C3_CONNECT_MS);
    await expect(pair.c3.transmissionSymbol()).toHaveAttribute("data-phase", "sending");
    await pair.c3.advance(C3_SEND_MS);
    await expect(pair.c3.transmissionSymbol()).toHaveAttribute("data-phase", "succeeded");
    await expect(pair.c3.screen()).toContainText("D-ECG transmission was successful");

    await expect
      .poll(() =>
        started.instructor.eventsOfType("reportTransmitted").map((entry) => entry.payload.site),
      )
      .toEqual(["Site 1", "Site 1"]);

    await page.setViewportSize(PANEL_VIEWPORT);
    const panel = new ControlPanelPage(page);
    await panel.open(started.created.sessionId, started.created.instructorToken);

    const debriefing = new DebriefingPage(page);
    await debriefing.openFrame();
    await debriefing.showChronology();
    await expectRowsInOrder(debriefing, [
      "12-lead ECG sent: MonitorL15 → Site 1",
      "12-lead ECG sent: MonitorC3 → Site 1",
    ]);
  });
});
