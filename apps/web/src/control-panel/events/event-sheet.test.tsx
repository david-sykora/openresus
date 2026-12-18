import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf, parseRules } from "../../styles/css-rules.test-support.js";
import { CLOSE_AFTER_ENTRY_STORAGE_KEY } from "./close-after-entry.js";
import EVENT_SHEET from "./event-sheet.module.css?raw";
import { NOW_MS, RUN_STARTED_MS, openSheet, renderBar } from "./sheet.test-support.js";

import type { RenderedBar } from "./sheet.test-support.js";

afterEach(() => {
  cleanup();
});

/** Lets the promise of a command settle. */
async function flush(): Promise<void> {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
}

function sheet(): HTMLElement {
  return screen.getByRole("dialog", { name: "Record an event" });
}

function sheetIsOpen(): boolean {
  return screen.queryByRole("dialog", { name: "Record an event" }) !== null;
}

function press(name: string | RegExp): void {
  fireEvent.click(within(sheet()).getByRole("button", { name }));
}

function keepOpen(): void {
  fireEvent.click(within(sheet()).getByRole("checkbox", { name: "Close after recording" }));
}

function choose(name: string): void {
  fireEvent.click(within(sheet()).getByRole("radio", { name }));
}

function logged(
  seq: number,
  payload: Readonly<Record<string, unknown>>,
  at = NOW_MS,
): Readonly<Record<string, unknown>> {
  return { seq, sessionTimeMs: at, source: "instructor", type: "recordEvent", payload };
}

function firstDrugRow(): HTMLElement {
  const row = within(sheet()).getAllByRole("listitem").at(0);
  if (row === undefined) {
    throw new Error("The sheet has no drug row");
  }
  return row;
}

function closeAfterBox(): HTMLInputElement {
  return within(sheet()).getByRole<HTMLInputElement>("checkbox", { name: "Close after recording" });
}

function lastCommand(bar: RenderedBar): unknown {
  return bar.fake.commands.at(-1);
}

describe("event sheet: time offset", () => {
  it("labels now with the run time and sends no time for it", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    expect(within(sheet()).getByRole("radio", { name: "now 1:00" })).toBeTruthy();
    press("Adrenaline 1 mg");
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "iv",
    });
  });

  it.each([
    ["−10 s", 90_000],
    ["−30 s", 70_000],
    ["−1 min", 40_000],
  ])("sends the session time minus %s", async (label, occurredAtMs) => {
    const bar = renderBar({ startedAtMs: 10_000 });
    openSheet();
    keepOpen();
    choose(label);
    press("Intubation");
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      catalogueItemId: "intubation",
      occurredAtMs,
    });
  });

  it("resets the time to now after every entry", async () => {
    renderBar();
    openSheet();
    keepOpen();
    choose("−30 s");
    expect(within(sheet()).getByRole("radio", { name: "−30 s" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    press("Intubation");
    await flush();
    expect(
      within(sheet()).getByRole("radio", { name: "now 1:00" }).getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("sets an offset before the start of the run to the start and says so", async () => {
    const bar = renderBar({ startedAtMs: 90_000 });
    openSheet();
    keepOpen();
    choose("−1 min");
    expect(
      within(sheet()).getByText("Before the start of the run – the time 0:00 is recorded."),
    ).toBeTruthy();
    press("Intubation");
    await flush();
    expect(lastCommand(bar)).toMatchObject({ occurredAtMs: 90_000 });
  });

  it("accepts a typed run time m:ss between 0 and now", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    choose("other…");
    fireEvent.input(within(sheet()).getByLabelText("Run time (m:ss)"), {
      target: { value: "0:25" },
    });
    press("Intubation");
    await flush();
    expect(lastCommand(bar)).toMatchObject({ occurredAtMs: RUN_STARTED_MS + 25_000 });
  });

  it("refuses a typed time that is not a time or is later than now, and disables the entries", () => {
    const bar = renderBar();
    openSheet();
    choose("other…");
    const field = within(sheet()).getByLabelText("Run time (m:ss)");
    fireEvent.input(field, { target: { value: "abc" } });
    expect(within(sheet()).getByText("Enter a time like m:ss.")).toBeTruthy();
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(
      within(sheet()).getByRole("button", { name: "Intubation" }).hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.input(field, { target: { value: "1:01" } });
    expect(within(sheet()).getByText("The time must be between 0:00 and 1:00.")).toBeTruthy();
    press("Intubation");
    expect(bar.fake.commands).toHaveLength(0);
    fireEvent.input(field, { target: { value: "1:00" } });
    expect(
      within(sheet()).getByRole("button", { name: "Intubation" }).hasAttribute("disabled"),
    ).toBe(false);
  });

  it("reads now as preparation, clamps at session time 0 and disables other… in preparation", async () => {
    const bar = renderBar({ startedAtMs: null, nowMs: 20_000 });
    openSheet();
    keepOpen();
    expect(within(sheet()).getByRole("radio", { name: "now preparation" })).toBeTruthy();
    expect(within(sheet()).getByRole("radio", { name: "other…" }).hasAttribute("disabled")).toBe(
      true,
    );
    choose("−1 min");
    expect(within(sheet()).queryByText(/Before the start of the run/u)).toBeNull();
    press("Intubation");
    await flush();
    expect(lastCommand(bar)).toMatchObject({ occurredAtMs: 0 });
    bar.clock.advanceBy(500);
    choose("−10 s");
    press("Intubation");
    await flush();
    expect(lastCommand(bar)).toMatchObject({ occurredAtMs: 10_500 });
  });
});

describe("event sheet: drugs", () => {
  it("offers a row for each of the first four drugs with a button for each dose", () => {
    renderBar();
    openSheet();
    const rows = within(sheet()).getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector("span")?.textContent)).toEqual([
      "Adrenaline",
      "Amiodarone",
      "Magnesium sulfate",
      "Crystalloid",
      "Other drug",
    ]);
    expect(within(sheet()).getByRole("button", { name: "Adrenaline 0.5 mg i.m." })).toBeTruthy();
    expect(within(sheet()).getByRole("button", { name: "Amiodarone 150 mg" })).toBeTruthy();
    expect(within(sheet()).getByRole("button", { name: "Magnesium sulfate 2 g" })).toBeTruthy();
    expect(within(sheet()).getByRole("button", { name: "Crystalloid 500 ml" })).toBeTruthy();
  });

  it("sends the item, the dose and the selected route, i.v. first", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    press("Amiodarone 300 mg");
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      catalogueItemId: "amiodarone",
      doseText: "300 mg",
      route: "iv",
    });
    fireEvent.click(within(sheet()).getAllByRole("radio", { name: "i.o." }).at(0) ?? sheet());
    press("Crystalloid 250 ml");
    await flush();
    expect(lastCommand(bar)).toMatchObject({ catalogueItemId: "crystalloid", route: "io" });
  });

  it("MD-04 offers the routes i.v., i.o., i.m. and i.n. and records adrenaline 0.5 mg i.m. with its own route", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    const route = within(sheet()).getAllByRole("radiogroup", { name: "Route" }).at(0) ?? sheet();
    expect(
      within(route)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["i.v.", "i.o.", "i.m.", "i.n."]);
    press("Adrenaline 0.5 mg i.m.");
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "0.5 mg",
      route: "im",
    });
  });

  it("MD-04 disables the doses of a drug that is not given by the chosen route", () => {
    renderBar();
    openSheet();
    fireEvent.click(within(sheet()).getAllByRole("radio", { name: "i.m." }).at(0) ?? sheet());
    const enabled = (name: string): boolean =>
      !within(sheet()).getByRole("button", { name }).hasAttribute("disabled");
    expect(enabled("Amiodarone 300 mg")).toBe(false);
    expect(enabled("Crystalloid 250 ml")).toBe(false);
    expect(enabled("Adrenaline 1 mg")).toBe(true);
    expect(enabled("Adrenaline 0.5 mg i.m.")).toBe(true);
  });

  it("CR-25 shows not given yet and then the count, the run time of the last dose and the time since it", () => {
    const bar = renderBar();
    openSheet();
    const adrenaline = firstDrugRow();
    expect(within(adrenaline).getByText("not given yet")).toBeTruthy();
    bar.fake.log(
      logged(1, { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" }, 70_000),
      logged(2, { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" }, 90_000),
    );
    expect(within(adrenaline).getByText("2× · 0:50 · 0:10 ago")).toBeTruthy();
  });

  it("takes a retracted entry out of the tally and shows preparation for an entry from before the run", () => {
    const bar = renderBar();
    openSheet();
    const adrenaline = firstDrugRow();
    bar.fake.log(
      logged(1, { catalogueItemId: "adrenaline", doseText: "1 mg" }, 20_000),
      logged(2, { catalogueItemId: "adrenaline", doseText: "1 mg" }, 90_000),
      {
        seq: 3,
        sessionTimeMs: 91_000,
        source: "instructor",
        type: "retractEvent",
        payload: { targetSeq: 2 },
      },
    );
    expect(within(adrenaline).getByText("1× · preparation")).toBeTruthy();
    bar.fake.log({
      seq: 4,
      sessionTimeMs: 92_000,
      source: "instructor",
      type: "retractEvent",
      payload: { targetSeq: 1 },
    });
    expect(within(adrenaline).getByText("not given yet")).toBeTruthy();
  });

  it("CR-25 leaves the paused time out of the tally times", () => {
    const bar = renderBar();
    openSheet();
    const adrenaline = firstDrugRow();
    bar.fake.pauseRun(60_000);
    bar.fake.resumeRun(80_000);
    bar.fake.log(
      logged(3, { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" }, 90_000),
    );
    // Run time of the dose: 90 s - 40 s start - 20 s pause = 0:30; now it is 1:00 - 20 s = 0:40.
    expect(within(adrenaline).getByText("1× · 0:30 · 0:10 ago")).toBeTruthy();
  });

  it("sends a further drug with its dose", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    press("Search the catalogue…");
    const dialog = screen.getByRole("dialog", { name: "More drugs" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Atropine 1 mg" }));
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      catalogueItemId: "atropine",
      doseText: "1 mg",
      route: "iv",
    });
    expect(screen.queryByRole("dialog", { name: "More drugs" })).toBeNull();
    expect(sheetIsOpen()).toBe(true);
  });

  it("requires a name for another drug and sends the dose only when one is typed", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    press("Search the catalogue…");
    const dialog = screen.getByRole("dialog", { name: "More drugs" });
    fireEvent.click(within(dialog).getByRole("button", { name: "+ Other drug…" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Record" }));
    expect(within(dialog).getByText("Enter the name of the drug.")).toBeTruthy();
    expect(bar.fake.commands).toHaveLength(0);
    const name = within(dialog).getByLabelText("Drug name");
    expect(name.getAttribute("maxlength")).toBe("80");
    fireEvent.input(name, { target: { value: "  Nitroglycerin " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Record" }));
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      catalogueItemId: "other-drug",
      text: "Nitroglycerin",
      route: "iv",
    });
    bar.clock.advanceBy(500);
    press("Search the catalogue…");
    const again = screen.getByRole("dialog", { name: "More drugs" });
    fireEvent.click(within(again).getByRole("button", { name: "+ Other drug…" }));
    fireEvent.input(within(again).getByLabelText("Drug name"), { target: { value: "Ketamine" } });
    fireEvent.input(within(again).getByLabelText("Dose (optional)"), {
      target: { value: "50 mg" },
    });
    fireEvent.click(within(again).getByRole("button", { name: "Record" }));
    await flush();
    expect(lastCommand(bar)).toMatchObject({ text: "Ketamine", doseText: "50 mg" });
  });
});

describe("event sheet: calls, procedures and note", () => {
  it("sends a call, a procedure and a state item with the item alone", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    for (const [name, id] of [
      ["EMS called", "ems-called"],
      ["HEMS arrived", "hems-arrived"],
      ["Resuscitation team called", "resus-team-called"],
      ["Supraglottic airway", "supraglottic-airway"],
      ["Bag-mask ventilation", "bag-mask-ventilation"],
      ["IO access", "io-access"],
      ["ROSC", "rosc"],
    ] as const) {
      fireEvent.click(within(sheet()).getByText(name));
      await flush();
      expect(lastCommand(bar)).toEqual({ type: "recordEvent", catalogueItemId: id });
    }
  });

  it("shows the time of an entered item, and the last one that was not retracted", () => {
    const bar = renderBar();
    openSheet();
    expect(within(sheet()).getByRole("button", { name: "ROSC" }).className).not.toContain(
      "entered",
    );
    bar.fake.log(
      logged(1, { catalogueItemId: "rosc" }, 70_000),
      logged(2, { catalogueItemId: "rosc" }, 95_000),
      {
        seq: 3,
        sessionTimeMs: 96_000,
        source: "instructor",
        type: "retractEvent",
        payload: { targetSeq: 2 },
      },
    );
    const tile = within(sheet()).getByRole("button", { name: /^ROSC/u });
    expect(tile.textContent).toContain("0:30");
    expect(tile.className).toContain("entered");
  });

  it("OQ-328 shows only the time of its own last entry on the arrival of a paired call", () => {
    const bar = renderBar();
    openSheet();
    bar.fake.log(
      logged(1, { catalogueItemId: "ems-called" }, 50_000),
      logged(2, { catalogueItemId: "ems-arrived" }, 80_000),
    );
    const arrived = within(sheet()).getByRole("button", { name: /^EMS arrived/u });
    expect(arrived.textContent).toBe("EMS arrived0:40");
    expect(within(sheet()).getByRole("button", { name: /^EMS called/u }).textContent).toBe(
      "EMS called0:10",
    );
    bar.clock.advanceBy(30_000);
    expect(within(sheet()).getByRole("button", { name: /^EMS arrived/u }).textContent).toBe(
      "EMS arrived0:40",
    );
  });

  it("reaches the other procedure and state items through More procedures", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    press("More procedures…");
    const dialog = screen.getByRole("dialog", { name: "More procedures" });
    for (const name of ["Rhythm check", "Pulse check", "CPR ended"]) {
      expect(within(dialog).getByRole("button", { name })).toBeTruthy();
    }
    fireEvent.click(within(dialog).getByRole("button", { name: "Pulse check" }));
    await flush();
    expect(lastCommand(bar)).toEqual({ type: "recordEvent", catalogueItemId: "pulse-check" });
    expect(screen.queryByRole("dialog", { name: "More procedures" })).toBeNull();
  });

  it("keeps Save disabled while the note is empty and sends the note as text", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    const save = within(sheet()).getByRole("button", { name: "Save" });
    expect(save.hasAttribute("disabled")).toBe(true);
    const field = within(sheet()).getByRole<HTMLTextAreaElement>("textbox", { name: "Note" });
    expect(field.getAttribute("placeholder")).toBe("E.g. “the leader did not assign roles”");
    expect(field.getAttribute("maxlength")).toBe("500");
    fireEvent.input(field, { target: { value: "   " } });
    expect(save.hasAttribute("disabled")).toBe(true);
    fireEvent.input(field, { target: { value: " The leader did not assign roles " } });
    expect(save.hasAttribute("disabled")).toBe(false);
    fireEvent.click(save);
    await flush();
    expect(lastCommand(bar)).toEqual({
      type: "recordEvent",
      text: "The leader did not assign roles",
    });
    expect(field.value).toBe("");
  });

  it("keeps the note when the session refuses it", async () => {
    const bar = renderBar();
    bar.fake.outcome = { ok: false, error: "invalidPayload" };
    openSheet();
    const field = within(sheet()).getByRole<HTMLTextAreaElement>("textbox", { name: "Note" });
    fireEvent.input(field, { target: { value: "Keep me" } });
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await flush();
    expect(field.value).toBe("Keep me");
  });
});

describe("event sheet: after an entry", () => {
  it("closes the sheet after an accepted entry and leaves no undo in the panel", async () => {
    const bar = renderBar();
    openSheet();
    press("Adrenaline 1 mg");
    await flush();
    expect(sheetIsOpen()).toBe(false);
    bar.fake.log(logged(1, { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" }));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.queryByText("Adrenaline 1 mg i.v.")).toBeNull();
  });

  it("gives focus back to + Event when the entry closes the sheet", async () => {
    renderBar();
    openSheet();
    const dose = within(sheet()).getByRole("button", { name: "Adrenaline 1 mg" });
    dose.focus();
    fireEvent.click(dose);
    await flush();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^\+ Event/u }));
  });

  it("stays open after an entry when Close after recording is off and remembers the choice", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    expect(bar.services.localStore.getItem(CLOSE_AFTER_ENTRY_STORAGE_KEY)).toBe("false");
    press("Adrenaline 1 mg");
    await flush();
    expect(sheetIsOpen()).toBe(true);
    press("Intubation");
    await flush();
    expect(sheetIsOpen()).toBe(true);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Close" }));
    cleanup();
    const second = renderBar();
    second.services.localStore.setItem(CLOSE_AFTER_ENTRY_STORAGE_KEY, "false");
    openSheet();
    expect(closeAfterBox().checked).toBe(false);
  });

  it("is on by default", () => {
    renderBar();
    openSheet();
    expect(closeAfterBox().checked).toBe(true);
  });

  it("keeps the sheet open and announces the error when the session refuses the entry", async () => {
    const bar = renderBar();
    bar.fake.outcome = { ok: false, error: "conflict" };
    openSheet();
    press("Adrenaline 1 mg");
    await flush();
    expect(sheetIsOpen()).toBe(true);
    expect(within(sheet()).getByRole("alert").textContent).toBe("The training refused the change.");
    bar.fake.outcome = { ok: true };
    bar.clock.advanceBy(600);
    press("Adrenaline 1 mg");
    await flush();
    expect(sheetIsOpen()).toBe(false);
  });

  it("sends one entry for two taps on the same button within 500 ms", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    const dose = within(sheet()).getByRole("button", { name: "Adrenaline 1 mg" });
    fireEvent.click(dose);
    bar.clock.advanceBy(499);
    fireEvent.click(dose);
    await flush();
    expect(bar.fake.commands).toHaveLength(1);
    bar.clock.advanceBy(1);
    fireEvent.click(dose);
    await flush();
    expect(bar.fake.commands).toHaveLength(2);
  });

  it("counts taps on different buttons separately", async () => {
    const bar = renderBar();
    openSheet();
    keepOpen();
    press("Adrenaline 1 mg");
    press("Adrenaline 0.5 mg i.m.");
    press("Intubation");
    await flush();
    expect(bar.fake.commands).toHaveLength(3);
  });

  it("disables the entries while the panel is not joined", () => {
    renderBar({ enabled: false });
    expect(screen.getByRole("button", { name: /^\+ Event/u }).hasAttribute("disabled")).toBe(true);
  });

  it("disables the entries when the connection is lost while the sheet is open", async () => {
    const bar = renderBar();
    openSheet();
    bar.setEnabled(false);
    expect(
      within(sheet()).getByRole("button", { name: "Adrenaline 1 mg" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(
      within(sheet()).getByRole("button", { name: "Intubation" }).hasAttribute("disabled"),
    ).toBe(true);
    press("Adrenaline 1 mg");
    await flush();
    expect(bar.fake.commands).toHaveLength(0);
    bar.setEnabled(true);
    expect(
      within(sheet()).getByRole("button", { name: "Adrenaline 1 mg" }).hasAttribute("disabled"),
    ).toBe(false);
  });
});

describe("event sheet: dialog behaviour", () => {
  it("is a dialog named by its title and moves focus into it", () => {
    renderBar();
    const dialog = openSheet();
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes with Escape and with × and returns focus to + Event", () => {
    renderBar();
    const opener = screen.getByRole("button", { name: /^\+ Event/u });
    fireEvent.keyDown(openSheet(), { key: "Escape" });
    expect(sheetIsOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
    openSheet();
    fireEvent.click(within(sheet()).getByRole("button", { name: "Close" }));
    expect(sheetIsOpen()).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("CR-05 CR-24 covers the dock: it is inert under the sheet and a click outside closes the sheet", () => {
    renderBar();
    openSheet();
    const dock = document.querySelector('[data-region="dock"]');
    expect(dock?.hasAttribute("inert")).toBe(true);
    const scrim = sheet().parentElement;
    expect(scrim).not.toBeNull();
    if (scrim !== null) {
      fireEvent.pointerDown(scrim);
      fireEvent.click(scrim);
    }
    expect(sheetIsOpen()).toBe(false);
    expect(dock?.hasAttribute("inert")).toBe(false);
  });

  it("CR-24 MX-82 shows the sections in sentence case: the drugs and the note, then the calls and the procedures", () => {
    renderBar();
    openSheet();
    const titles = within(sheet())
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual(["Drugs", "Note", "Calls", "Procedures"]);
    expect(within(sheet()).getByText("can tick a task of the scenario")).toBeTruthy();
  });

  it("MX-82 is the adaptive dialog with the wide surface class", () => {
    renderBar();
    openSheet();
    expect(sheet().className).toMatch(/adaptive/u);
    expect(sheet().className).toMatch(/eventDialog/u);
  });

  it("MX-82 puts the drugs and the note in the left column and the calls and the procedures in the right one", () => {
    renderBar();
    openSheet();
    const columns = [...sheet().querySelectorAll("section")].map(
      (section) => section.closest("[class*='column']") ?? section,
    );
    const [drugs, note, calls, procedures] = columns;
    expect(drugs).toBe(note);
    expect(calls).toBe(procedures);
    expect(drugs).not.toBe(calls);
  });

  it("shows the sheet in Czech", () => {
    renderBar({ locale: "cs" });
    const opener = screen.getByRole("button", { name: /^\+ Událost/u });
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Zapsat událost" });
    for (const text of ["Léky", "Volání", "Výkony", "Poznámka", "Zavřít po zápisu", "Cesta"]) {
      expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(within(dialog).getByText("mohou odškrtnout úkol scénáře")).toBeTruthy();
    expect(within(dialog).getByRole("radio", { name: "teď 1:00" })).toBeTruthy();
    expect(
      within(dialog).getByRole("textbox", { name: "Poznámka" }).getAttribute("placeholder"),
    ).toBe("Např. „vedoucí nepřidělil role“");
  });
});

describe("MX-82 the layout of the event dialog", () => {
  it("MX-82 has one column below 700 px and two columns from 700 px", () => {
    expect(declarationsOf(EVENT_SHEET, ".columns").get("grid-template-columns")).toBe(
      "minmax(0, 1fr)",
    );
    const wide = parseRules(EVENT_SHEET).filter((rule) => rule.selector === ".columns")[1];
    expect(wide?.declarations.get("grid-template-columns")).toBe("repeat(2, minmax(0, 1fr))");
    expect(EVENT_SHEET).toMatch(/@container \(min-width: 700px\) \{\s*dialog\.eventDialog/u);
  });

  it("MX-82 makes the dialog 900 px wide from 700 px and never wider than the window minus 24 px each side", () => {
    const rule = parseRules(EVENT_SHEET).find(
      (candidate) => candidate.selector === "dialog.eventDialog",
    );
    expect(rule?.declarations.get("width")).toBe(
      "min(56.25rem, calc(100% - 2 * var(--app-space-5)))",
    );
    expect(rule?.declarations.get("max-width")).toBe("56.25rem");
  });

  it("MX-82 lays the drugs out as cards, two in a row, one in a row from 700 px to 999 px", () => {
    expect(declarationsOf(EVENT_SHEET, ".drugList").get("grid-template-columns")).toBe(
      "repeat(2, minmax(0, 1fr))",
    );
    expect(EVENT_SHEET).toMatch(
      /@container \(min-width: 700px\) and \(max-width: 999px\) \{\s*\.drugList \{\s*grid-template-columns: minmax\(0, 1fr\);/u,
    );
    expect(declarationsOf(EVENT_SHEET, ".tileGrid").get("grid-template-columns")).toBe(
      "repeat(2, minmax(0, 1fr))",
    );
  });
});

describe("event sheet: recording masks (AN-09)", () => {
  it("AN-09 marks the note field, the drug search, the custom drug fields and the drug names for a recording", () => {
    renderBar();
    openSheet();
    const note = within(sheet()).getByRole("textbox", { name: "Note" });
    expect(note.hasAttribute("data-analytics-mask")).toBe(true);
    press("Search the catalogue…");
    const dialog = screen.getByRole("dialog", { name: "More drugs" });
    expect(within(dialog).getByRole("searchbox").hasAttribute("data-analytics-mask")).toBe(true);
    expect(
      within(dialog)
        .getByRole("button", { name: "Atropine 1 mg" })
        .querySelector("[data-analytics-mask]"),
    ).not.toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "+ Other drug…" }));
    expect(within(dialog).getByLabelText("Drug name").hasAttribute("data-analytics-mask")).toBe(
      true,
    );
    expect(
      within(dialog).getByLabelText("Dose (optional)").hasAttribute("data-analytics-mask"),
    ).toBe(true);
  });
});
