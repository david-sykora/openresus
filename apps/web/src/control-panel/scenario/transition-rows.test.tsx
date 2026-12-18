import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import {
  NOW_MS,
  SCENARIO_MS,
  parentOf,
  progressOf,
  transitionOf,
} from "./scenario.test-support.js";
import TRANSITION_LIST from "./transition-list.module.css?raw";
import { renderView } from "./view.test-support.js";

import type { RenderedView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

/**
 * Mounts the strip on the fixture view (the run started `SCENARIO_MS` before now) with the view
 * `overrides` laid over it and opens the panel "Tasks", whose rows are the shared transition rows.
 */
function panelWith(overrides: Readonly<Record<string, unknown>> = {}): RenderedView {
  return renderView({
    view: progressOf(overrides),
    nowMs: NOW_MS,
    startedAtMs: NOW_MS - SCENARIO_MS,
  });
}

function row(name: RegExp | string): HTMLElement {
  return screen.getByRole("button", { name });
}

const TIMED = "Asystolie, Time, Bez výboje 5 minut";

describe("MX-21 the transition rows of the panel", () => {
  it("MX-21 lists the transitions with the source, the label and the countdown of a time transition", () => {
    panelWith();
    expect(screen.getByText("TRANSITION TO THE NEXT PHASE")).toBeTruthy();
    const monitor = row("VF – 3. cyklus, Monitor, Výboj ≥ 150 J");
    const timed = row(TIMED);
    expect(timed.parentElement?.getAttribute("data-deterioration")).toBe("true");
    expect(timed.parentElement?.textContent).toContain("deterioration ·");
    expect(timed.parentElement?.textContent).toContain("2:00");
    const source = parentOf(monitor).querySelector<HTMLElement>("[tabindex='0']");
    expect(source?.textContent).toBe("Monitor");
    expect(source?.getAttribute("title")).toContain("monitor records the matching action");
    expect(row("ROSC, Instructor, Obnovení oběhu")).toBeTruthy();
    expect(declarationsOf(TRANSITION_LIST, ".row").get("min-height")).toBe("3rem");
  });

  it("MX-21 counts the time down and fills the deterioration row from the scenario time, not from the arrival of the view", () => {
    const { clock } = panelWith();
    const timed = parentOf(row(TIMED));
    expect(timed.textContent).toContain("2:00");
    expect(timed.getAttribute("style")).toContain("--fill: 40%");
    clock.advanceBy(60_000);
    expect(timed.textContent).toContain("1:00");
    expect(timed.getAttribute("style")).toContain("--fill: 70%");
    clock.advanceBy(60_000);
    expect(timed.textContent).toContain("0:00");
    expect(timed.getAttribute("style")).toContain("--fill: 100%");
    clock.advanceBy(60_000);
    expect(timed.textContent).toContain("0:00");
    expect(timed.getAttribute("style")).toContain("--fill: 100%");
  });

  it("MX-21 stops the countdown while the run is paused and goes on after it", () => {
    const { clock, fake } = panelWith();
    clock.advanceBy(10_000);
    fake.pauseRun(NOW_MS + 10_000);
    const timed = parentOf(row(TIMED));
    const before = timed.textContent;
    expect(before).toContain("1:50");
    clock.advanceBy(30_000);
    expect(timed.textContent).toBe(before);
    fake.resumeRun(NOW_MS + 40_000);
    clock.advanceBy(10_000);
    expect(timed.textContent).toContain("1:40");
  });

  it("MX-21 marks the proposed and the suppressed rows and says what a waiting row waits for", () => {
    panelWith({
      current: {
        ...progressOf().current,
        transitions: [
          transitionOf(0, "VF – 3. cyklus", "monitor", "Výboj ≥ 150 J", {
            proposed: true,
            holds: true,
          }),
          transitionOf(1, "Asystolie", "time", "Bez výboje 5 minut", { suppressed: true }),
          transitionOf(2, "ROSC", "task", "Úkoly hotové", { blockedBy: "čeká na: Adrenalin" }),
        ],
      },
    });
    expect(
      row("VF – 3. cyklus, Monitor, Výboj ≥ 150 J").parentElement?.getAttribute("data-proposed"),
    ).toBe("true");
    const suppressed = parentOf(row(TIMED));
    expect(suppressed.getAttribute("data-suppressed")).toBe("true");
    expect(suppressed.textContent).toContain("rejected");
    expect(row("ROSC, Task, Úkoly hotové · čeká na: Adrenalin")).toBeTruthy();
  });

  it("MX-21 sends fireTransition with the index of a tapped row, without a question", async () => {
    const { fake } = panelWith();
    fireEvent.click(row("ROSC, Instructor, Obnovení oběhu"));
    for (let step = 0; step < 5; step += 1) {
      await Promise.resolve();
    }
    expect(fake.commands.at(-1)).toEqual({ type: "fireTransition", transitionIndex: 2 });
  });
});
