import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import {
  CHECKLIST_ID,
  marked,
  phaseEntered,
  shock,
  summaryOf,
  viewOf,
} from "../scenario/view-fixtures.test-support.js";
import { renderDebriefing } from "./debriefing.test-support.js";

import type { RenderedDebriefing } from "./debriefing.test-support.js";

afterEach(() => {
  cleanup();
});

const SCENARIO = summaryOf(viewOf());

/** An entry the server wrote. */
function serverEntry(
  seq: number,
  sessionTimeMs: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return { seq, sessionTimeMs, source: "server", type, payload };
}

/**
 * The course of a scenario: a shock within the deadline, three phases and a branch, a change of the
 * patient by hand, the adrenaline 80 s late, the scenario ended by the instructor and the run over.
 */
function scenarioRun(view: RenderedDebriefing): void {
  view.fake.log(
    phaseEntered(1, 40_000, "vf-first-cycle", "start", "VF – cycle 1"),
    shock(2, 120_000),
    phaseEntered(3, 120_000, "vf-second-cycle", "auto", "VF – cycle 2"),
    serverEntry(4, 130_000, "scenarioPatientOverridden", {
      command: "setRhythm",
      scenarioMs: 90_000,
    }),
    phaseEntered(5, 200_000, "vf-after-third-shock", "auto", "VF after the 3rd shock"),
    marked(6, "adrenaline", "met", 400_000),
    phaseEntered(7, 440_000, "asystole", "auto", "Asystole"),
    serverEntry(8, 500_000, "scenarioEnded", { cause: "stopped", scenarioMs: 460_000 }),
  );
  view.fake.endRun(520_000);
}

function debriefed(): RenderedDebriefing {
  const view = renderDebriefing({
    checklistId: CHECKLIST_ID,
    scenario: SCENARIO,
    nowMs: 600_000,
  });
  scenarioRun(view);
  return view;
}

/** The parts of the summary line of a card, without the separators. */
function partsOf(categoryId: string): string[] {
  const summary = document
    .getElementById(`debrief-head-${categoryId}`)
    ?.querySelector("span[class*='summary']");
  if (summary === null || summary === undefined) {
    return [];
  }
  return [
    ...summary.querySelectorAll(":scope > span:not([aria-hidden]):not([class*='srOnly'])"),
  ].map((part) => part.textContent);
}

function tile(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-tile="${id}"]`);
  if (found === null) {
    throw new Error(`no tile ${id}`);
  }
  return found;
}

describe("DB-01 the tiles of the key tasks", () => {
  it("DB-01 adds one tile per key task after the six, in the order of the scenario", () => {
    debriefed();
    const ids = [...document.querySelectorAll<HTMLElement>("[data-tile]")].map(
      (element) => element.dataset["tile"],
    );
    expect(ids).toEqual([
      "cpr",
      "firstShock",
      "adrenaline",
      "shocks",
      "rosc",
      "runLength",
      "task:first-shock",
      "task:adrenaline",
      "task:twelve-lead",
    ]);
  });

  it("DB-01 gives the time from the start of the scenario to the task and whether it was within its deadline", () => {
    debriefed();
    expect(tile("task:first-shock").textContent).toBe(
      "To First shock (at least 150 J)1:20within 2:00 of phase start · on time",
    );
    expect(tile("task:adrenaline").textContent).toBe(
      "To Adrenaline 1 mg IV or IO6:00within 2:00 of phase start · late",
    );
  });

  it("DB-01 says 'not done' for a key task that was not met", () => {
    debriefed();
    expect(tile("task:twelve-lead").textContent).toBe("To Acquire a 12-lead ECG–not done");
  });

  it("DB-01 shows the same tiles in Czech", () => {
    renderDebriefing({
      checklistId: CHECKLIST_ID,
      scenario: SCENARIO,
      nowMs: 600_000,
      locale: "cs",
    });
    expect(tile("task:twelve-lead").textContent).toBe("Do Pořídit 12svodové EKG–neprovedeno");
  });

  it("DB-01 adds no tile to a session without a scenario", () => {
    renderDebriefing();
    expect(document.querySelectorAll("[data-tile]")).toHaveLength(6);
  });
});

describe("DB-01 the lane of the phases and the course", () => {
  it("DB-01 draws the lane Phases first, with one bar per phase the run entered", () => {
    debriefed();
    const card = screen.getByRole("region", { name: "Run timeline" });
    const labels = [...card.querySelectorAll("svg text")].map((text) => text.textContent);
    expect(labels.slice(0, 2)).toEqual(["Phases", "Rhythm"]);
    const bars = [...card.querySelectorAll("svg title")].map((title) => title.textContent);
    expect(bars).toContain("VF – cycle 1, 0:00 – 1:20");
    expect(bars).toContain("Asystole, 6:40 – 7:40");
  });

  it("DB-01 tints a deterioration phase red and marks a change of the patient by hand with a tooltip", () => {
    debriefed();
    const card = screen.getByRole("region", { name: "Run timeline" });
    const asystole = [...card.querySelectorAll("svg title")].find((title) =>
      title.textContent.startsWith("Asystole"),
    );
    expect(asystole?.parentElement?.getAttribute("class")).toContain("phaseDeterioration");
    const ticks = [...card.querySelectorAll("svg title")].filter(
      (title) => title.textContent === "Changed by hand",
    );
    expect(ticks).toHaveLength(1);
  });

  it("DB-01 writes the line about the course under the lanes", () => {
    debriefed();
    expect(
      screen.getByText(
        "Course: 4 phases, 1 branch. Scenario ended at 7:40 (ended by the instructor), run ended at 8:00.",
      ),
    ).toBeTruthy();
  });

  it("DB-01 draws no lane and no line for a session without a scenario", () => {
    renderDebriefing();
    const card = screen.getByRole("region", { name: "Run timeline" });
    expect([...card.querySelectorAll("svg text")].map((text) => text.textContent)).not.toContain(
      "Phases",
    );
    expect(screen.queryByText(/^Course:/u)).toBeNull();
  });
});

describe("DB-02 the summary and the accordion by phases", () => {
  it("DB-01 writes the summary of the whole scenario without critical items or a verdict", () => {
    debriefed();
    expect(screen.getByText("met 2/30 · late 1")).toBeTruthy();
  });

  it("DB-02 makes a card of each phase and group, in the order of the scenario, with its number or initial", () => {
    debriefed();
    const heads = [...document.querySelectorAll<HTMLElement>('[id^="debrief-head-"]')];
    expect(heads.map((head) => head.id)).toEqual([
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
    expect(heads[0]?.textContent).toContain("1");
    expect(heads.at(-2)?.textContent.startsWith("C")).toBe(true);
    expect(heads.at(-1)?.textContent.startsWith("S")).toBe(true);
  });

  it("DB-02 writes the counts of a card: done, late, not met and not done", () => {
    debriefed();
    expect(partsOf("vf-first-cycle")).toEqual(["done 1", "not done 3"]);
    expect(partsOf("vf-after-third-shock")).toEqual(["done 1", "late 1", "not done 3"]);
    expect(partsOf("rosc")).toEqual(["not done 3"]);
  });

  it("DB-02 counts a task marked not met in the danger part of the card", () => {
    const view = debriefed();
    view.fake.log(marked(9, "start-cpr", "notMet", 60_000));
    expect(partsOf("vf-first-cycle")).toEqual(["done 1", "not met 1", "not done 2"]);
  });

  it("DB-02 shows the read-only rows of a card with 'late' next to the time, the note and the link to the view", () => {
    const view = debriefed();
    fireEvent.click(document.getElementById("debrief-head-vf-after-third-shock") ?? document.body);
    const panel = document.getElementById("debrief-panel-vf-after-third-shock");
    expect(panel?.textContent).toContain("late by 1:20");
    fireEvent.click(
      screen.getByRole("button", { name: "Edit in the scenario VF after the 3rd shock" }),
    );
    expect(view.shownEvaluation.count).toBe(1);
  });

  it("DB-02 lists the scenario rows in the chronology with the titles of the phases and the names of the tasks", () => {
    debriefed();
    if (document.querySelector('[role="radio"]') !== null) {
      fireEvent.click(screen.getByRole("radio", { name: "Chronological" }));
    }
    const list = document.body.textContent;
    expect(list).toContain("Scenario: phase VF – cycle 2 (automatically)");
    expect(list).toContain("Scenario: phase VF – cycle 1 begins");
    expect(list).toContain("Adrenaline 1 mg IV or IO: met");
    expect(
      within(document.body).getAllByText(/Scenario ended by the instructor/u).length,
    ).toBeGreaterThan(0);
  });

  it("DB-02 names the filter of the chronology 'Only tasks' for a scenario and 'Only A–E' for a session without one", () => {
    debriefed();
    expect(screen.getByRole("button", { name: /^Only tasks/u })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Only A–E/u })).toBeNull();
    cleanup();
    renderDebriefing();
    expect(screen.getByRole("button", { name: /^Only A–E/u })).toBeTruthy();
  });
});

describe("the language switch in the Debriefing", () => {
  it("changes the names of the tasks, the cards, the tiles and the titles of the entries at once, without a remount", () => {
    const [locale, setLocale] = createSignal<"en" | "cs">("en");
    const view = renderDebriefing({
      checklistId: CHECKLIST_ID,
      scenario: SCENARIO,
      nowMs: 600_000,
      localeSignal: locale,
    });
    view.fake.log(
      serverEntry(1, 40_000, "scenarioPhaseEntered", {
        fromPhaseId: null,
        toPhaseId: "vf-first-cycle",
        toTitle: { en: "VF – cycle 1", cs: "VF – 1. cyklus" },
        cause: "start",
        scenarioMs: 0,
      }),
      shock(2, 120_000),
      marked(3, "adrenaline", "met", 400_000),
    );
    view.fake.endRun(520_000);

    expect(tile("task:first-shock").textContent).toContain("First shock (at least 150 J)");
    expect(document.body.textContent).toContain("Scenario: phase VF – cycle 1 begins");
    expect(document.body.textContent).toContain("Adrenaline 1 mg IV or IO: met");
    expect(document.getElementById("debrief-head-communication")?.textContent).toContain("C");

    setLocale("cs");

    expect(tile("task:first-shock").textContent).toContain("První výboj (alespoň 150 J)");
    expect(document.body.textContent).toContain("Scénář: začíná fáze VF – 1. cyklus");
    expect(document.body.textContent).toContain(
      "Adrenalin 1 mg intravenózně nebo intraoseálně: splněno",
    );
    expect(document.getElementById("debrief-head-communication")?.textContent).toContain("K");
    expect(document.body.textContent).not.toContain("First shock");
  });
});
