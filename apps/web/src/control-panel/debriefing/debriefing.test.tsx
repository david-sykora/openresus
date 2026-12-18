import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { CHECKLIST_ID, summaryOf, viewOf } from "../scenario/view-fixtures.test-support.js";
import { CHRONOLOGY_WINDOW } from "./ChronologyList.js";
import DEBRIEFING from "./debriefing.module.css?raw";
import {
  NOW_MS,
  deviceAction,
  logged,
  marked,
  recorded,
  renderDebriefing,
  shock,
} from "./debriefing.test-support.js";

import type { RenderDebriefingOptions, RenderedDebriefing } from "./debriefing.test-support.js";

afterEach(() => {
  cleanup();
});

/** Lets the promise of a command settle. */
async function flush(): Promise<void> {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
}

/** The built-in scenario ALS adult as `session:state.scenario`. */
const SCENARIO = summaryOf(viewOf());

/** Mounts the tab for a session with the scenario ALS adult and its compiled checklist. */
function renderScenario(options: RenderDebriefingOptions = {}): RenderedDebriefing {
  return renderDebriefing({ checklistId: CHECKLIST_ID, scenario: SCENARIO, ...options });
}

/** A log with CPR, adrenaline, a shock and a mark; the run is one minute old. */
function logRun(view: RenderedDebriefing): void {
  view.fake.log(
    logged(1, "setFlags", { flags: { cprInProgress: true } }, 55_000),
    recorded(2, { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" }, 70_000),
    shock(3, 80_000),
    marked(4, "start-cpr", "met", 50_000),
  );
}

function tile(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-tile="${id}"]`);
  if (found === null) {
    throw new Error(`no tile ${id}`);
  }
  return found;
}

function entryRow(name: string | RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

describe("Debriefing: key times", () => {
  it("DB-02 shows a dash and 'not yet' in every tile of a run without entries", () => {
    renderDebriefing();
    expect(tile("cpr").textContent).toBe("To CPR–not yet");
    expect(tile("shocks").textContent).toBe("Shocks–not yet");
    expect(tile("runLength").textContent).toBe("Run length1:00in progress");
  });

  it("DB-02 fills the tiles from the log while the run goes", () => {
    const view = renderDebriefing();
    expect(tile("firstShock").textContent).toContain("–");
    logRun(view);
    expect(tile("cpr").textContent).toBe("To CPR0:15started at 0:15");
    expect(tile("firstShock").textContent).toBe(
      "To 1st shock0:402:00 · 200 J".replace("2:00", "0:40"),
    );
    expect(tile("adrenaline").textContent).toBe("To adrenaline0:300:30 · 1 dose");
    expect(tile("shocks").textContent).toBe("Shocks1200 J");
  });

  it("DB-02 moves the run length once a second with the injected clock", () => {
    const view = renderDebriefing();
    expect(tile("runLength").textContent).toContain("1:00");
    view.clock.advanceBy(5000);
    expect(tile("runLength").textContent).toContain("1:05");
  });

  it("DB-02 stops the run length at the end of the run and says it ended", () => {
    const view = renderDebriefing({ endedAtMs: 100_000 });
    view.clock.advanceBy(60_000);
    expect(tile("runLength").textContent).toBe("Run length1:00ended");
  });

  it("DB-01 shows an event from preparation as 'preparation'", () => {
    const view = renderDebriefing();
    view.fake.log(logged(1, "setFlags", { flags: { cprInProgress: true } }, 20_000));
    expect(tile("cpr").textContent).toBe("To CPRpreparationpreparation");
  });

  it("DB-02 shows the tiles in Czech", () => {
    renderDebriefing({ locale: "cs" });
    expect(tile("cpr").textContent).toBe("Do KPR–zatím ne");
    expect(screen.getByRole("region", { name: "Debriefing" })).toBeTruthy();
  });
});

describe("Debriefing: category accordion", () => {
  it("DB-03 shows one collapsed card per category with a summary line", () => {
    const view = renderScenario();
    logRun(view);
    const heads = screen.getAllByRole("button", { expanded: false });
    expect(heads.map((head) => head.getAttribute("id"))).toEqual([
      "debrief-head-vf-first-cycle",
      "debrief-head-vf-second-cycle",
      "debrief-head-vf-after-second-shock",
      "debrief-head-vf-after-third-shock",
      "debrief-head-refractory-vf",
      "debrief-head-rosc",
      "debrief-head-post-rosc",
      "debrief-head-handover",
      "debrief-head-asystole",
      "debrief-head-communication",
      "debrief-head-scene-orientation",
    ]);
    expect(heads[0]?.textContent).toContain("done 2");
    expect(heads[0]?.textContent).toContain("not done 2");
  });

  it("DB-03 opens and closes a card with aria-expanded and shows the rows read-only", () => {
    const view = renderScenario();
    logRun(view);
    const head = document.getElementById("debrief-head-vf-first-cycle");
    expect(head?.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(head ?? document.body);
    expect(head?.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById("debrief-panel-vf-first-cycle") ?? document.body;
    expect(within(panel).getAllByRole("img", { name: "met" })).toHaveLength(2);
    expect(within(panel).getAllByRole("img", { name: "not done" })).toHaveLength(2);
    expect(within(panel).queryByRole("button", { name: /Start chest compressions/u })).toBeNull();
    expect(within(panel).getByText("written by hand")).toBeTruthy();
    fireEvent.click(head ?? document.body);
    expect(head?.getAttribute("aria-expanded")).toBe("false");
  });

  it("DB-03 shows the AUTO badge and the evidence of an automatic tick", () => {
    const view = renderScenario();
    logRun(view);
    fireEvent.click(document.getElementById("debrief-head-vf-first-cycle") ?? document.body);
    const panel = document.getElementById("debrief-panel-vf-first-cycle") ?? document.body;
    expect(within(panel).getAllByText("AUTO")).toHaveLength(1);
    expect(within(panel).getByText(/Evidence: Shock 3 · 200 J · 0:40/u)).toBeTruthy();
  });

  it("DB-03 draws a not met item in words and in the danger summary", () => {
    const view = renderScenario();
    view.fake.log(marked(1, "leader-roles", "notMet", 60_000));
    const head = document.getElementById("debrief-head-communication");
    expect(head?.textContent).toContain("not met 1");
    fireEvent.click(head ?? document.body);
    const panel = document.getElementById("debrief-panel-communication") ?? document.body;
    expect(within(panel).getByRole("img", { name: "not met" })).toBeTruthy();
  });

  it("DB-03 saves the note of a category with setCategoryNote", async () => {
    const view = renderScenario();
    fireEvent.click(document.getElementById("debrief-head-vf-first-cycle") ?? document.body);
    fireEvent.click(screen.getByRole("button", { name: "Note… VF – cycle 1" }));
    fireEvent.input(screen.getByLabelText("Note: VF – cycle 1"), {
      target: { value: "Late shock" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "setCategoryNote",
      categoryId: "vf-first-cycle",
      text: "Late shock",
    });
  });

  it("DB-03 offers the link to edit the marks in the panel Tasks", () => {
    const view = renderScenario();
    fireEvent.click(document.getElementById("debrief-head-rosc") ?? document.body);
    fireEvent.click(screen.getByRole("button", { name: /^Edit in .* ROSC$/u }));
    expect(view.shownEvaluation.count).toBe(1);
  });

  it("DB-03 replaces the accordion with 'No checklist' when there is none", () => {
    renderDebriefing({ checklistId: null });
    expect(screen.getByText("No checklist")).toBeTruthy();
    expect(screen.queryByRole("button", { expanded: false })).toBeNull();
  });

  it("the debriefing of a record of version 1 of a reworded scenario shows the run without its checklist", () => {
    for (const id of ["acs-stemi", "motorcycle-impalement"]) {
      const view = renderDebriefing({ checklistId: `scenario:${id}:v1`, scenario: SCENARIO });
      logRun(view);
      // This build has no definition of version 1, so there is no checklist: no cards, no marks, no key-task tiles.
      expect(screen.getByText("No checklist")).toBeTruthy();
      expect(screen.queryByRole("button", { expanded: false })).toBeNull();
      expect(document.querySelector("[data-tile^='task:']")).toBeNull();
      // The rest of the run still shows: the key times and the chronology.
      expect(tile("cpr").textContent).toBe("To CPR0:15started at 0:15");
      expect(tile("shocks").textContent).toBe("Shocks1200 J");
      expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
      cleanup();
    }
  });

  it("DB-03 asks before a navigation throws an unsaved note away", () => {
    const view = renderScenario();
    fireEvent.click(document.getElementById("debrief-head-vf-first-cycle") ?? document.body);
    fireEvent.click(screen.getByRole("button", { name: "Note… VF – cycle 1" }));
    fireEvent.input(screen.getByLabelText("Note: VF – cycle 1"), { target: { value: "Unsaved" } });
    let left = false;
    view.guard.request(() => {
      left = true;
    });
    expect(left).toBe(false);
    expect(screen.getByRole("dialog", { name: "Discard changes?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(left).toBe(true);
  });
});

describe("Debriefing: chronological list", () => {
  it("DB-04 lists every item in time order with the run time, the text and the tag", () => {
    const view = renderScenario();
    logRun(view);
    const rows = screen
      .getAllByRole("listitem")
      .filter(
        (item) =>
          item.querySelector("button#debrief-row-4") !== null ||
          item.querySelector("button[id^='debrief-row-']") !== null,
      );
    expect(rows.map((row) => row.textContent)).toEqual([
      "0:10Start chest compressions and ventilation 30:2: met1",
      "0:15CPR startedinstructor",
      "0:30Adrenaline 1 mg i.v.entry",
      "0:40Shock 3 · 200 J1",
    ]);
  });

  it("DB-04 'Only tasks' shows only evidence of a criterion and the marks", () => {
    const view = renderScenario();
    logRun(view);
    view.fake.log(logged(5, "setRhythm", { rhythmId: "vf" }, 90_000));
    expect(screen.getByRole("button", { name: /Rhythm: Ventricular fibrillation/u })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Only tasks Off" }));
    expect(screen.queryByRole("button", { name: /Rhythm: Ventricular fibrillation/u })).toBeNull();
    expect(screen.getByRole("button", { name: /Start chest compressions.*: met/u })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Shock 3 · 200 J/u })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Only tasks On" }));
    expect(screen.getByRole("button", { name: /Rhythm: Ventricular fibrillation/u })).toBeTruthy();
  });

  it("DB-04 says so when there are no entries", () => {
    renderDebriefing();
    expect(screen.getByText("No entries yet")).toBeTruthy();
  });

  it("DB-04 shows a retracted entry struck through with 'retracted' and an edited one with 'edited'", () => {
    const view = renderDebriefing();
    logRun(view);
    view.fake.log(
      recorded(5, { catalogueItemId: "lidocaine" }, 85_000),
      logged(6, "retractEvent", { targetSeq: 5 }, 86_000),
      logged(7, "amendEvent", { targetSeq: 2, doseText: "0,5 mg" }, 87_000),
    );
    expect(entryRow(/Lidocaine/u).textContent).toContain("retracted");
    expect(entryRow(/Adrenaline 0,5 mg/u).textContent).toContain("edited");
  });

  it("DB-04 shows only the latest 200 rows and adds 200 older ones on request", () => {
    const view = renderDebriefing();
    const entries = Array.from({ length: CHRONOLOGY_WINDOW + 50 }, (_unused, index) =>
      logged(index + 1, "setRhythm", { rhythmId: "vf" }, 41_000 + index),
    );
    view.fake.log(...entries);
    expect(document.querySelectorAll("button[id^='debrief-row-']")).toHaveLength(CHRONOLOGY_WINDOW);
    fireEvent.click(screen.getByRole("button", { name: "Show older entries (50)" }));
    expect(document.querySelectorAll("button[id^='debrief-row-']")).toHaveLength(
      CHRONOLOGY_WINDOW + 50,
    );
    expect(screen.queryByRole("button", { name: /Show older entries/u })).toBeNull();
  });
});

const PACING_ON = { on: true, rateBpm: 70, currentMa: 80, mode: "demand", paused: false };

describe("Debriefing: device-state rows", () => {
  it("NX-03 shows the Sync, analysis and NIBP rows of the device in the chronology with the device as source", () => {
    const view = renderDebriefing();
    view.fake.log(
      deviceAction(1, "syncChanged", { on: true }, 50_000),
      deviceAction(2, "analysisStarted", {}, 51_000),
      deviceAction(3, "nibpMeasured", { systolic: 120, diastolic: 80, mean: 93 }, 52_000),
      deviceAction(4, "nibpFailed", { kind: "weakPulse" }, 53_000),
    );

    const rows = Array.from(document.querySelectorAll("button[id^='debrief-row-']")).map(
      (row) => row.textContent,
    );
    expect(rows).toEqual([
      "0:10Sync onMonitorL15 4002",
      "0:11Analysis startedMonitorL15 4002",
      "0:12NIBP 120/80 (93)MonitorL15 4002",
      "0:13NIBP failed: Weak pulseMonitorL15 4002",
    ]);
  });

  it("NX-03 shows the rows in Czech", () => {
    const view = renderDebriefing({ locale: "cs" });
    view.fake.log(
      deviceAction(1, "syncChanged", { on: true }, 50_000),
      deviceAction(2, "nibpFailed", { kind: "motion" }, 51_000),
    );

    expect(screen.getByRole("button", { name: /Sync zapnut/u })).toBeTruthy();
    expect(screen.getByRole("button", { name: /NIBP selhalo: Pohyb/u })).toBeTruthy();
  });

  it("NX-03 shows a capture row with the source patient", () => {
    const view = renderDebriefing();
    view.fake.log({
      seq: 1,
      sessionTimeMs: 50_000,
      source: "server",
      type: "pacingCaptureChanged",
      payload: { deviceInstanceId: TEST_DEVICE_INSTANCE_ID, captured: true, mechanical: false },
    });

    expect(entryRow(/Electrical capture/u).textContent).toBe("0:10Electrical capturepatient");
  });

  it("NX-03 shows the derived pacing rows and the closing set row once the session time is 10 s past the change", () => {
    const view = renderDebriefing();
    view.fake.log(deviceAction(1, "pacingChanged", PACING_ON, 50_000));

    const rows = Array.from(document.querySelectorAll("button[id^='debrief-row-']"));
    expect(rows.map((row) => row.textContent)).toEqual([
      "0:10Pacing started · Demand · 70/min · 80 mAMonitorL15 4002",
      "0:20Pacing set · Demand · 70/min · 80 mAMonitorL15 4002",
    ]);
    expect(new Set(rows.map((row) => row.id)).size).toBe(2);
  });

  it("NX-03 reads the pacing rows up to the end of a run that ended before the set row was due", () => {
    const view = renderDebriefing({ endedAtMs: 59_000 });
    view.fake.log(deviceAction(1, "pacingChanged", PACING_ON, 50_000));

    expect(
      Array.from(document.querySelectorAll("button[id^='debrief-row-']")).map(
        (row) => row.textContent,
      ),
    ).toEqual(["0:10Pacing started · Demand · 70/min · 80 mAMonitorL15 4002"]);
  });
});

describe("Debriefing: corrections", () => {
  it("DB-05 sends only the changed dose from the dialog of a manual entry", async () => {
    const view = renderDebriefing();
    logRun(view);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    expect(within(dialog).getByLabelText<HTMLInputElement>("Run time (m:ss)").value).toBe("0:30");
    fireEvent.input(within(dialog).getByLabelText("Dose"), { target: { value: "0,5 mg" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "amendEvent",
      targetSeq: 2,
      doseText: "0,5 mg",
    });
    expect(screen.queryByRole("dialog", { name: "Edit entry" })).toBeNull();
  });

  it("DB-05 sends only the changed time", async () => {
    const view = renderDebriefing();
    logRun(view);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    fireEvent.input(within(dialog).getByLabelText("Run time (m:ss)"), {
      target: { value: "0:20" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "amendEvent",
      targetSeq: 2,
      occurredAtMs: 60_000,
    });
  });

  it("DB-05 keeps 'Save' off until something changed and shows the problem of a time", () => {
    const view = renderDebriefing();
    logRun(view);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    const save = within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(true);
    fireEvent.input(within(dialog).getByLabelText("Run time (m:ss)"), {
      target: { value: "9:00" },
    });
    expect(save.disabled).toBe(true);
    expect(within(dialog).getByText("The time must be between 0:00 and 1:00.")).toBeTruthy();
    fireEvent.input(within(dialog).getByLabelText("Run time (m:ss)"), { target: { value: "abc" } });
    expect(within(dialog).getByText("Enter a time like m:ss.")).toBeTruthy();
  });

  it("DB-05 keeps the dialog open and says so when the session refuses the correction", async () => {
    const view = renderDebriefing();
    logRun(view);
    view.fake.outcome = { ok: false, error: "conflict" };
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    fireEvent.input(within(dialog).getByLabelText("Dose"), { target: { value: "2 mg" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await flush();
    expect(within(dialog).getByRole("alert").textContent).toBe("The training refused the change.");
  });

  it("DB-05 asks before it retracts and then sends retractEvent", async () => {
    const view = renderDebriefing();
    logRun(view);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    fireEvent.click(screen.getByRole("button", { name: "Retract entry" }));
    expect(screen.getByText(/stays in the record, marked as retracted/u)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Dose")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retract entry" }));
    fireEvent.click(screen.getByRole("button", { name: "Retract" }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({ type: "retractEvent", targetSeq: 2 });
  });

  it("DB-05 shows the value an amendment replaced ('originally')", () => {
    const view = renderDebriefing();
    logRun(view);
    view.fake.log(
      logged(5, "amendEvent", { targetSeq: 2, occurredAtMs: 60_000, doseText: "0,5 mg" }, 90_000),
    );
    fireEvent.click(entryRow(/Adrenaline 0,5 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    expect(within(dialog).getByText("originally 0:30")).toBeTruthy();
    expect(within(dialog).getByText("originally 1 mg")).toBeTruthy();
  });

  it("DB-05 opens 'Note on entry' for an automatic entry and sends annotateEvent", async () => {
    const view = renderDebriefing();
    logRun(view);
    fireEvent.click(entryRow(/Shock 3/u));
    const dialog = screen.getByRole("dialog", { name: "Note on entry" });
    const save = within(dialog).getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save.disabled).toBe(true);
    fireEvent.input(within(dialog).getByLabelText("Note"), { target: { value: " Late shock " } });
    fireEvent.click(save);
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "annotateEvent",
      targetSeq: 3,
      text: "Late shock",
    });
  });

  it("NX-03 DB-05 a note on a derived pacing row is a note on the pacingChanged entry it comes from, and shows under the row", async () => {
    const view = renderDebriefing();
    view.fake.log(deviceAction(7, "pacingChanged", PACING_ON, 50_000));
    fireEvent.click(entryRow(/Pacing started/u));
    const dialog = screen.getByRole("dialog", { name: "Note on entry" });
    fireEvent.input(within(dialog).getByLabelText("Note"), { target: { value: "Too low" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await flush();

    expect(view.fake.commands.at(-1)).toEqual({
      type: "annotateEvent",
      targetSeq: 7,
      text: "Too low",
    });
    view.fake.log(logged(8, "annotateEvent", { targetSeq: 7, text: "Too low" }, 90_000));
    expect(entryRow(/Pacing started/u).textContent).toContain("Note: Too low");
    expect(entryRow(/Pacing set/u).textContent).not.toContain("Note: Too low");
  });

  it("DB-05 shows the notes on an entry under its row and in its dialog", () => {
    const view = renderDebriefing();
    logRun(view);
    view.fake.log(logged(5, "annotateEvent", { targetSeq: 3, text: "Second try" }, 90_000));
    expect(entryRow(/Shock 3/u).textContent).toContain("Note: Second try");
    fireEvent.click(entryRow(/Shock 3/u));
    expect(screen.getByText("Second try", { selector: "li" })).toBeTruthy();
  });

  it("DB-05 opens the note dialog, not the correction, for a retracted entry", () => {
    const view = renderDebriefing();
    logRun(view);
    view.fake.log(logged(5, "retractEvent", { targetSeq: 2 }, 90_000));
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    expect(screen.getByRole("dialog", { name: "Note on entry" })).toBeTruthy();
  });

  it("DB-05 opens the note dialog of the entry from a mark row, not a popover", () => {
    const view = renderScenario();
    logRun(view);
    fireEvent.click(entryRow(/Start chest compressions.*: met/u));
    expect(screen.getByRole("dialog", { name: "Note on entry" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: /· met by hand$/u })).toBeNull();
  });

  it("DB-05 does not send while the history of the log is still read", () => {
    const view = renderDebriefing({ history: "loading" });
    logRun(view);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    expect(within(dialog).getByLabelText<HTMLInputElement>("Dose").disabled).toBe(true);
  });
});

describe("Debriefing: after the run", () => {
  it("stays usable when the run ended: corrections and notes still work", async () => {
    const view = renderDebriefing({ endedAtMs: 100_000 });
    logRun(view);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    fireEvent.input(screen.getByLabelText("Dose"), { target: { value: "2 mg" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await flush();
    expect(view.fake.commands.at(-1)).toMatchObject({ type: "amendEvent", doseText: "2 mg" });
  });

  it("opens the event sheet for a late entry without the time offsets but with 'other…'", () => {
    renderDebriefing({ endedAtMs: 100_000 });
    fireEvent.click(screen.getByRole("button", { name: "+ Record later" }));
    const sheet = screen.getByRole("dialog", { name: "Record an event" });
    expect(within(sheet).getByRole("radio", { name: "now 1:00" })).toBeTruthy();
    expect(within(sheet).getByRole("radio", { name: "other…" })).toBeTruthy();
    expect(within(sheet).queryByRole("radio", { name: "−10 s" })).toBeNull();
    expect(within(sheet).queryByRole("radio", { name: "−30 s" })).toBeNull();
    expect(within(sheet).queryByRole("radio", { name: "−1 min" })).toBeNull();
  });

  it("records a late entry at a typed run time", async () => {
    const view = renderDebriefing({ endedAtMs: 100_000 });
    fireEvent.click(screen.getByRole("button", { name: "+ Record later" }));
    const sheet = screen.getByRole("dialog", { name: "Record an event" });
    fireEvent.click(within(sheet).getByRole("radio", { name: "other…" }));
    fireEvent.input(within(sheet).getByLabelText("Run time (m:ss)"), { target: { value: "0:30" } });
    fireEvent.click(within(sheet).getByRole("button", { name: /^ROSC/u }));
    await flush();
    expect(view.fake.commands.at(-1)).toMatchObject({
      type: "recordEvent",
      catalogueItemId: "rosc",
      occurredAtMs: 70_000,
    });
  });

  it("disables the late entry while the panel is not joined", () => {
    renderDebriefing({ enabled: false });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "+ Record later" }).disabled).toBe(
      true,
    );
  });
});

describe("Debriefing: compact layout", () => {
  it("DB-04 shows the accordion or the list behind a segmented control", () => {
    const view = renderScenario({ density: "compact" });
    logRun(view);
    expect(screen.getByRole("radio", { name: "Evaluation", checked: true })).toBeTruthy();
    expect(document.getElementById("debrief-head-vf-first-cycle")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Adrenaline 1 mg/u })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Chronological" }));
    expect(document.getElementById("debrief-head-vf-first-cycle")).toBeNull();
    expect(entryRow(/Adrenaline 1 mg/u)).toBeTruthy();
  });

  it("shows both halves side by side in the full layout, without the segmented control", () => {
    const view = renderScenario({ density: "full" });
    logRun(view);
    expect(screen.queryByRole("radio", { name: "Chronological" })).toBeNull();
    expect(document.getElementById("debrief-head-vf-first-cycle")).not.toBeNull();
    expect(entryRow(/Adrenaline 1 mg/u)).toBeTruthy();
    expect(NOW_MS).toBe(100_000);
  });
});

describe("Debriefing: the timeline and the Card look", () => {
  it("CR-26 puts the timeline card under the key-time tiles", () => {
    renderDebriefing();
    const tiles = screen.getByRole("list", { name: "Key times" });
    const card = screen.getByRole("region", { name: "Run timeline" });
    expect(tiles.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(card.getAttribute("data-variant")).toBe("flat");
  });

  it("CR-27 writes the section titles in sentence case", () => {
    renderDebriefing();
    expect(screen.getByText("Chronologically")).toBeTruthy();
    expect(screen.queryByText("CHRONOLOGICALLY")).toBeNull();
  });

  it("CR-27 lets the time column of a chronology row grow with its text and puts the cards on the Card look", () => {
    const entry = declarationsOf(DEBRIEFING, ".entryButton");
    expect(entry.get("grid-template-columns")).toBe(
      "minmax(3.25rem, max-content) minmax(0, 1fr) auto",
    );
    expect(declarationsOf(DEBRIEFING, ".entryTime").get("white-space")).toBe("nowrap");
    for (const selector of [".card", ".tile"]) {
      expect(declarationsOf(DEBRIEFING, selector).get("border-radius")).toBe("var(--radius-card)");
      expect(declarationsOf(DEBRIEFING, selector).get("border")).toBe(
        "var(--border-width) solid var(--color-line)",
      );
    }
  });
});

describe("Debriefing: recording masks (AN-09)", () => {
  it("AN-09 marks the text of an entry, its notes, the note field and the fields of a correction", () => {
    const view = renderDebriefing();
    logRun(view);
    view.fake.log(logged(5, "annotateEvent", { targetSeq: 3, text: "Second try" }, 90_000));
    const row = entryRow(/Shock 3/u);
    expect(row.querySelectorAll("[data-analytics-mask]").length).toBeGreaterThanOrEqual(2);
    fireEvent.click(row);
    const note = screen.getByRole("dialog", { name: "Note on entry" });
    expect(within(note).getByLabelText("Note").hasAttribute("data-analytics-mask")).toBe(true);
    expect(within(note).getByText("Second try").hasAttribute("data-analytics-mask")).toBe(true);
    cleanup();
    const other = renderDebriefing();
    logRun(other);
    fireEvent.click(entryRow(/Adrenaline 1 mg/u));
    const dialog = screen.getByRole("dialog", { name: "Edit entry" });
    expect(within(dialog).getByLabelText("Dose").hasAttribute("data-analytics-mask")).toBe(true);
  });

  it("AN-09 marks the saved note of a checklist category and its field", () => {
    renderScenario();
    fireEvent.click(document.getElementById("debrief-head-vf-first-cycle") ?? document.body);
    fireEvent.click(screen.getByRole("button", { name: "Note… VF – cycle 1" }));
    const field = screen.getByLabelText("Note: VF – cycle 1");
    expect(field.hasAttribute("data-analytics-mask")).toBe(true);
    cleanup();
    const saved = renderScenario();
    saved.fake.log(
      logged(6, "setCategoryNote", { categoryId: "vf-first-cycle", text: "Late shock" }, 60_000),
    );
    fireEvent.click(document.getElementById("debrief-head-vf-first-cycle") ?? document.body);
    expect(screen.getByText("Late shock").hasAttribute("data-analytics-mask")).toBe(true);
  });
});
