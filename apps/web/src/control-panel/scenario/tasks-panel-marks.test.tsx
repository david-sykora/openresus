import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { marked, phaseEntered, shock, viewOf } from "./view-fixtures.test-support.js";
import { renderView } from "./view.test-support.js";

import type { RenderedView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

/** Lets the promise of a command settle. */
async function flush(): Promise<void> {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
}

function row(name: string | RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

function lastCommand(view: RenderedView): unknown {
  return view.fake.commands.at(-1);
}

const CPR = "Start chest compressions and ventilation 30:2";

describe("SV-03 marking a task", () => {
  it("SV-03 marks a not done task met with the time of the command", async () => {
    const view = renderView();
    fireEvent.click(row(`${CPR}, not done`));
    await flush();
    expect(lastCommand(view)).toEqual({
      type: "markCriterion",
      criterionId: "start-cpr",
      mark: "met",
    });
  });

  it.each([
    ["−10 s", 90_000],
    ["−30 s", 70_000],
    ["−1 min", 40_000],
  ])("SV-03 marks with the 'Recording time' offset %s", async (label, atMs) => {
    const view = renderView();
    fireEvent.click(screen.getByRole("radio", { name: label }));
    fireEvent.click(row(`${CPR}, not done`));
    await flush();
    expect(lastCommand(view)).toEqual({
      type: "markCriterion",
      criterionId: "start-cpr",
      mark: "met",
      atMs,
    });
  });

  it("SV-03 returns the time to now after a mark and clamps an offset to the start of the run", async () => {
    const view = renderView({ startedAtMs: 90_000 });
    fireEvent.click(screen.getByRole("radio", { name: "−1 min" }));
    expect(
      screen.getByText("Before the start of the run – the time 0:00 is recorded."),
    ).toBeTruthy();
    fireEvent.click(row(`${CPR}, not done`));
    await flush();
    expect(lastCommand(view)).toMatchObject({ atMs: 90_000 });
    expect(screen.getByRole("radio", { name: "now 0:10" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("SV-03 cycles not done, met, not met, not done and shows each next state at once", async () => {
    const view = renderView();
    fireEvent.click(row(`${CPR}, not done`));
    expect(row(new RegExp(`^${CPR}, met`, "u")).getAttribute("data-state")).toBe("met");
    await flush();
    fireEvent.click(row(new RegExp(`^${CPR}, met`, "u")));
    expect(row(`${CPR}, not met`).getAttribute("data-state")).toBe("notMet");
    await flush();
    expect(lastCommand(view)).toMatchObject({ criterionId: "start-cpr", mark: "notMet" });
    fireEvent.click(row(`${CPR}, not met`));
    expect(row(`${CPR}, not done`).getAttribute("data-state")).toBe("notDone");
    await flush();
    expect(lastCommand(view)).toMatchObject({ criterionId: "start-cpr", mark: "clear" });
  });

  it("SV-03 shows the server's state again when the mark is refused, and says so in the live region", async () => {
    const view = renderView();
    view.fake.outcome = { ok: false, error: "conflict" };
    fireEvent.click(row(`${CPR}, not done`));
    await flush();
    expect(row(`${CPR}, not done`).getAttribute("data-state")).toBe("notDone");
    expect(screen.getByText("The training refused the change.")).toBeTruthy();
  });

  it("SV-03 holds the marks while the history is read and when it could not be read", () => {
    renderView({ history: "loading" });
    expect(row(`${CPR}, not done`).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Loading the run record…")).toBeTruthy();
    cleanup();
    renderView({ history: "failed" });
    expect(screen.getByRole("alert").textContent).toBe(
      "The run record could not be loaded, so the evaluation cannot be changed.",
    );
  });

  it("SV-03 disables the marks while the panel is not joined", () => {
    renderView({ enabled: false });
    expect(row(`${CPR}, not done`).hasAttribute("disabled")).toBe(true);
    expect(
      within(screen.getByRole("dialog")).getByText("The panel is not connected to the server."),
    ).toBeTruthy();
  });
});

describe("SV-03 automatic ticks", () => {
  const FIRST_SHOCK = "First shock (at least 150 J)";

  it("SV-03 shows an automatic tick as AUTO with the time, the source and 'tap to confirm'", () => {
    const view = renderView();
    view.fake.log(shock(1, 70_000));
    const tick = row(`${FIRST_SHOCK}, met automatically at 0:30`);
    expect(tick.getAttribute("data-auto")).toBe("");
    expect(within(tick).getByText("AUTO")).toBeTruthy();
    expect(tick.textContent).toContain("tap to confirm");
  });

  it("SV-03 confirms an automatic tick with the time of its evidence", async () => {
    const view = renderView();
    view.fake.log(shock(1, 70_000));
    fireEvent.click(row(/^First shock \(at least 150 J\), met automatically/u));
    await flush();
    expect(lastCommand(view)).toEqual({
      type: "markCriterion",
      criterionId: "first-shock",
      mark: "met",
      atMs: 70_000,
    });
  });

  it("SV-03 OQ-327 clamps the time of the evidence to the start of the run when it lies before it", async () => {
    const view = renderView({ startedAtMs: 80_000 });
    view.fake.log(shock(1, 70_000));
    fireEvent.click(row(/^First shock \(at least 150 J\), met automatically/u));
    await flush();
    expect(lastCommand(view)).toEqual({
      type: "markCriterion",
      criterionId: "first-shock",
      mark: "met",
      atMs: 80_000,
    });
  });

  it("SV-03 takes a confirmed tick back with the next taps: not met, then cleared", async () => {
    const view = renderView();
    view.fake.log(shock(1, 70_000), marked(2, "first-shock", "met", 70_000));
    fireEvent.click(row(/^First shock \(at least 150 J\), met automatically, confirmed/u));
    await flush();
    expect(lastCommand(view)).toMatchObject({ criterionId: "first-shock", mark: "notMet" });
  });
});

describe("SV-03 the marks beside a task", () => {
  it("SV-03 shows 'late by m:ss' on a task met after its deadline from the entry of the phase", () => {
    const entries = [phaseEntered(1, 40_000, "vf-first-cycle", "start"), shock(2, 170_000)];
    renderView({
      view: viewOf({ entries, scenarioMs: 130_000 }),
      entries,
      nowMs: 200_000,
    });
    const tick = row(/^First shock \(at least 150 J\), met automatically/u);
    expect(within(tick).getByText("late by 0:10")).toBeTruthy();
    expect(tick.getAttribute("aria-describedby")).not.toBeNull();
  });

  it("SV-03 does not call a task late that is met on time", () => {
    const entries = [phaseEntered(1, 40_000, "vf-first-cycle", "start"), shock(2, 100_000)];
    renderView({ view: viewOf({ entries }), entries });
    expect(screen.queryByText(/^late by/u)).toBeNull();
  });

  it("SV-03 shows the yellow note and the condition of a task transition in the phase that has them", () => {
    renderView({ view: viewOf({ phaseId: "rosc" }) });
    const task = row("Stabilise the blood pressure, not done");
    expect(
      within(task).getByText(
        "After fluids or drugs, raise the pressure by hand in the patient card.",
      ),
    ).toBeTruthy();
    expect(within(task).getByText("condition for the transition to Po ROSC")).toBeTruthy();
    expect(
      within(row("Confirm pulse and signs of life, not done")).getByText(
        "condition for the transition to Po ROSC",
      ),
    ).toBeTruthy();
  });

  it("SV-03 shows no condition in a phase whose transitions name no task", () => {
    renderView();
    expect(screen.queryByText(/^condition for the transition/u)).toBeNull();
  });

  it("SV-03 shows the state in words and gives a not met task a mark and the word", () => {
    const view = renderView();
    view.fake.log(marked(1, "start-cpr", "notMet", 70_000));
    const task = row(`${CPR}, not met`);
    expect(task.textContent).toContain("✗");
    expect(task.textContent).toContain("not met");
    expect(task.hasAttribute("aria-pressed")).toBe(false);
  });
});
