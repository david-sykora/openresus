import { expect } from "../fixtures/test.js";

import type { DebriefingPage } from "../pages/debriefing.page.js";
import type { InstructorConnection } from "./instructor-connection.js";

/** Attaches the therapy electrodes, the ECG cable (5 wire, no electrode off) and the SpO2 probe. */
export async function attachTherapySensors(instructor: InstructorConnection): Promise<void> {
  await instructor.command({ type: "setAttachment", attachment: "pads", value: true });
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
  await instructor.command({ type: "setAttachment", attachment: "spo2Probe", value: true });
}

/** Attaches everything the desk has a switch for: the pads, the 5-wire ECG cable, the SpO2 probe, the capnography line, the cuff and the temperature probe (MX-61). */
export async function attachEverything(instructor: InstructorConnection): Promise<void> {
  await attachTherapySensors(instructor);
  await instructor.command({ type: "setAttachment", attachment: "co2Line", value: true });
  await instructor.command({ type: "setAttachment", attachment: "nibpCuff", value: true });
  await instructor.command({ type: "setAttachment", attachment: "tempProbe", value: true });
}

/**
 * Checks that the Debriefing chronology shows every text, each in a row below the row of the text
 * before it. A text may be the start of a row's text (`includes`); a text that appears more than
 * once is matched in turn, so a journey can follow a state that comes back.
 */
export async function expectRowsInOrder(
  debriefing: DebriefingPage,
  texts: readonly string[],
): Promise<void> {
  // The page gets the entries over its own socket, so the last rows can arrive after the test's own
  // connection saw them: the read and the order check are repeated until they hold (TE-03).
  await expect(async () => {
    const rows = await debriefing.region().locator("button[id^='debrief-row-']").allInnerTexts();
    let from = 0;
    for (const text of texts) {
      const found = rows.findIndex((row, index) => index >= from && row.includes(text));
      expect(
        found,
        `"${text}" below row ${String(from)} of: ${rows.join(" | ")}`,
      ).toBeGreaterThanOrEqual(0);
      from = found + 1;
    }
  }).toPass();
}
