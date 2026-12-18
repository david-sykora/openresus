import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { PatientSnapshotSchema } from "@openresus/protocol";
import type { PatientSnapshot } from "@openresus/protocol";

import { testSnapshot } from "../../session/fixtures.test-support.js";
import { declarationsOf, parseRules } from "../../styles/css-rules.test-support.js";
import TOKENS from "../../styles/tokens.css?raw";
import { NOW_MS, RUN_STARTED_MS, renderBar } from "../events/sheet.test-support.js";
import DOCK from "./dock.module.css?raw";

import type { RenderedBar } from "../events/sheet.test-support.js";

afterEach(() => {
  cleanup();
});

/** The fixture snapshot with another rhythm category or CPR flag. */
function snapshotWith(
  category: "perfusing" | "nonPerfusing",
  cprInProgress: boolean,
  seq = 1,
): PatientSnapshot {
  const base = testSnapshot(seq);
  return PatientSnapshotSchema.parse({
    ...base,
    rhythm: { ...base.rhythm, category },
    flags: { ...base.flags, cprInProgress },
  });
}

function cprButton(): HTMLElement {
  return screen.getByRole("button", { name: /^CPR/u });
}

function lastCommand(bar: RenderedBar): unknown {
  return bar.fake.commands.at(-1);
}

function cprStartedAt(bar: RenderedBar, atMs: number): void {
  bar.fake.log({
    seq: 1,
    type: "setFlags",
    payload: { flags: { cprInProgress: true } },
    sessionTimeMs: atMs,
    source: "instructor",
  });
}

describe("MX-80 the dock", () => {
  it("MX-80 has the three places in the order CPR, time card, + Record an event", () => {
    renderBar();
    const dock = screen.getByRole("group", { name: "Run controls" });
    const slots = [
      cprButton(),
      screen.getByRole("group", { name: "Run time" }),
      screen.getByRole("button", { name: "+ Event" }),
    ];
    const order = slots.map((slot) => [...dock.querySelectorAll("*")].indexOf(slot));
    expect(order).toEqual([...order].sort((left, right) => left - right));
    expect(order.every((index) => index >= 0)).toBe(true);
  });

  it("MX-80 MX-88 dims and disables every place while the panel is not joined", () => {
    renderBar({ enabled: false });
    expect(screen.getByRole("group", { name: "Run controls" }).dataset["enabled"]).toBe("false");
    expect(cprButton().hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "+ Event" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Pause run" }).hasAttribute("disabled")).toBe(true);
  });
});

describe("MX-80 the CPR slot", () => {
  it("MX-80 off: perfusing rhythm and CPR off", () => {
    renderBar({ snapshot: snapshotWith("perfusing", false) });
    expect(cprButton().dataset["state"]).toBe("off");
    expect(cprButton().textContent).toContain("not running · start");
    expect(cprButton().getAttribute("aria-pressed")).toBe("false");
  });

  it("MX-80 need: a rhythm without a pulse and CPR off", () => {
    renderBar({ snapshot: snapshotWith("nonPerfusing", false) });
    expect(cprButton().dataset["state"]).toBe("need");
    expect(cprButton().textContent).toContain("no pulse · not running");
  });

  it("MX-80 on: a pulsing dot, the hint and the CPR duration", () => {
    const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true) });
    cprStartedAt(bar, NOW_MS - 42_000);
    expect(cprButton().dataset["state"]).toBe("on");
    expect(cprButton().textContent).toContain("running · tap to stop");
    expect(screen.getByTestId("cpr-pulse")).toBeTruthy();
    expect(screen.getByTestId("cpr-duration").textContent).toBe("0:42");
  });

  it("MX-80 pending: shows the wanted state at once, sends setFlags and says it is sending", () => {
    const bar = renderBar({ snapshot: snapshotWith("perfusing", false) });
    fireEvent.click(cprButton());
    expect(cprButton().dataset["state"]).toBe("pending");
    expect(cprButton().textContent).toContain("sending…");
    expect(cprButton().getAttribute("aria-pressed")).toBe("true");
    expect(cprButton().getAttribute("aria-busy")).toBe("true");
    expect(lastCommand(bar)).toEqual({ type: "setFlags", flags: { cprInProgress: true } });
  });

  it("MX-80 the CPR duration leaves out paused time", () => {
    const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true) });
    cprStartedAt(bar, NOW_MS - 50_000);
    bar.fake.pauseRun(NOW_MS - 30_000);
    bar.fake.resumeRun(NOW_MS - 10_000);
    expect(screen.getByTestId("cpr-duration").textContent).toBe("0:30");
  });
});

describe("MX-81 the run side of the time card", () => {
  it("MX-81 in preparation shows 'ready 0:00' and a start button that sends startRun", () => {
    const bar = renderBar({ startedAtMs: null });
    expect(screen.getByTestId("timer-caption").textContent).toBe("ready");
    expect(screen.getByTestId("timer-time").textContent).toBe("0:00");
    fireEvent.click(screen.getByRole("button", { name: "Start run" }));
    expect(lastCommand(bar)).toEqual({ type: "startRun" });
  });

  it("MX-81 while running shows the run time and a pause button that sends pauseRun", () => {
    const bar = renderBar();
    expect(screen.getByTestId("timer-caption").textContent).toBe("run");
    expect(screen.getByTestId("timer-time").textContent).toBe("1:00");
    bar.clock.advanceBy(61_000);
    expect(screen.getByTestId("timer-time").textContent).toBe("2:01");
    fireEvent.click(screen.getByRole("button", { name: "Pause run" }));
    expect(lastCommand(bar)).toEqual({ type: "pauseRun" });
  });

  it("MX-81 MX-104 marks the run time of one hour or more, which reads h:mm:ss, and not the minutes below it", () => {
    const bar = renderBar();
    const side = (): HTMLElement => screen.getByRole("group", { name: "Run time" });
    expect(side().hasAttribute("data-hours")).toBe(false);
    // 59:59 is the last reading of two digits of minutes; 1:00:00 is the first of the hours.
    bar.clock.advanceBy(3_539_000);
    expect(screen.getByTestId("timer-time").textContent).toBe("59:59");
    expect(side().hasAttribute("data-hours")).toBe(false);
    bar.clock.advanceBy(1_000);
    expect(screen.getByTestId("timer-time").textContent).toBe("1:00:00");
    expect(side().hasAttribute("data-hours")).toBe(true);
  });

  it("MX-81 while paused the time stands still, the caption is paused and the button resumes", () => {
    const bar = renderBar();
    bar.fake.pauseRun(NOW_MS);
    expect(screen.getByTestId("timer-caption").textContent).toBe("paused");
    expect(screen.getByTestId("timer-time").textContent).toBe("1:00");
    bar.clock.advanceBy(30_000);
    expect(screen.getByTestId("timer-time").textContent).toBe("1:00");
    fireEvent.click(screen.getByRole("button", { name: "Resume run" }));
    expect(lastCommand(bar)).toEqual({ type: "resumeRun" });
  });

  it("MX-81 after a pause the run time leaves the paused time out", () => {
    const bar = renderBar();
    bar.fake.pauseRun(NOW_MS);
    bar.clock.advanceBy(30_000);
    bar.fake.resumeRun(NOW_MS + 30_000);
    expect(screen.getByTestId("timer-caption").textContent).toBe("run");
    expect(screen.getByTestId("timer-time").textContent).toBe("1:00");
    bar.clock.advanceBy(10_000);
    expect(screen.getByTestId("timer-time").textContent).toBe("1:10");
  });

  it("MX-81 an ended run shows no start, pause or resume button", () => {
    const bar = renderBar();
    bar.fake.endRun(NOW_MS);
    expect(screen.queryByRole("button", { name: /run$/u })).toBeNull();
  });
});

describe("MX-81 the analysis tile", () => {
  it("MX-81 is always there and off while CPR is off: 'since last analysis –:––'", () => {
    renderBar({ snapshot: snapshotWith("perfusing", false) });
    const row = screen.getByRole("button", { name: /^Record a rhythm analysis/u });
    expect(row.dataset["phase"]).toBe("off");
    expect(row.textContent).toBe("since last analysis–:––");
  });

  it("MX-81 counts from the CPR start with the caption 'since analysis' (RP-04)", () => {
    const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true) });
    cprStartedAt(bar, NOW_MS - 65_000);
    const row = screen.getByRole("button", { name: /^Record a rhythm analysis/u });
    expect(row.dataset["phase"]).toBe("counting");
    expect(row.textContent).toBe("since analysis1:05");
    expect(screen.getByTestId("analysis-bar").style.width).toBe("54%");
  });

  it("MX-81 counts from the last rhythmAnalysed at or after the CPR start", () => {
    const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true) });
    cprStartedAt(bar, NOW_MS - 90_000);
    bar.fake.log({
      seq: 2,
      type: "rhythmAnalysed",
      payload: { source: "device" },
      sessionTimeMs: NOW_MS - 20_000,
      source: "device",
    });
    const row = screen.getByRole("button", { name: /^Record a rhythm analysis/u });
    expect(row.textContent).toBe("since analysis0:20");
  });

  it("MX-81 turns to warn from 1:45 and to due with 'analyse now' from 2:00", () => {
    const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true), nowMs: 300_000 });
    cprStartedAt(bar, 300_000 - 104_000);
    const row = (): HTMLElement =>
      screen.getByRole("button", { name: /^Record a rhythm analysis/u });
    expect(row().dataset["phase"]).toBe("counting");
    bar.clock.advanceBy(1_000);
    expect(row().dataset["phase"]).toBe("warn");
    bar.clock.advanceBy(14_000);
    expect(row().dataset["phase"]).toBe("warn");
    bar.clock.advanceBy(1_000);
    expect(row().dataset["phase"]).toBe("due");
    expect(row().textContent).toBe("analyse now2:00");
  });

  it.each([
    [103_000, "counting", "1:43"],
    [104_000, "counting", "1:44"],
    [105_000, "warn", "1:45"],
    [119_000, "warn", "1:59"],
    [120_000, "due", "2:00"],
    [121_000, "due", "2:01"],
  ] as const)(
    "MX-81 shows %s ms since the CPR start as %s at %s (min, max and ±1 of the 1:45 and 2:00 limits)",
    (elapsedMs, phase, time) => {
      const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true), nowMs: 300_000 });
      cprStartedAt(bar, 300_000 - elapsedMs);
      const row = screen.getByRole("button", { name: /^Record a rhythm analysis/u });
      expect(row.dataset["phase"]).toBe(phase);
      expect(row.textContent).toContain(time);
      expect(screen.getByTestId("analysis-bar").style.width).toBe(
        `${String(Math.round(Math.min(1, elapsedMs / 120_000) * 100))}%`,
      );
    },
  );

  it("MX-81 empties the bar while CPR is off and fills it exactly at the limit", () => {
    renderBar({ snapshot: snapshotWith("perfusing", false) });
    expect(screen.getByTestId("analysis-bar").style.width).toBe("0%");
  });

  it("MX-81 stands still while the run is paused", () => {
    const bar = renderBar({ snapshot: snapshotWith("nonPerfusing", true) });
    cprStartedAt(bar, NOW_MS - 60_000);
    bar.fake.pauseRun(NOW_MS);
    bar.clock.advanceBy(120_000);
    const row = screen.getByRole("button", { name: /^Record a rhythm analysis/u });
    expect(row.textContent).toBe("since analysis1:00");
    expect(row.dataset["phase"]).toBe("counting");
  });

  it("MX-81 a tap sends recordAnalysis, also with CPR off", () => {
    const bar = renderBar({ snapshot: snapshotWith("perfusing", false) });
    fireEvent.click(screen.getByRole("button", { name: /^Record a rhythm analysis/u }));
    expect(lastCommand(bar)).toEqual({ type: "recordAnalysis" });
  });
});

/** A joined MonitorB8: the session has no other monitor (MP-11). */
const B8_DEVICE = {
  deviceInstanceId: "323e4567-e89b-82d3-a456-426614174002",
  deviceId: "monitor-b8",
  connected: true,
  label: null,
  setupProfileId: null,
};

describe("NT-09 the dock in a session with only a MonitorB8 joined", () => {
  it("NT-09 shows the CPR switch and the analysis row, as the CPR switch of a team action", () => {
    renderBar({ snapshot: snapshotWith("nonPerfusing", false), devices: [B8_DEVICE] });

    expect(cprButton()).toBeDefined();
    expect(screen.getByRole("button", { name: /^Record a rhythm analysis/u })).toBeDefined();
  });

  it("NT-09 the CPR switch sends setFlags and the analysis row sends recordAnalysis", () => {
    const bar = renderBar({
      snapshot: snapshotWith("nonPerfusing", false),
      devices: [B8_DEVICE],
    });

    fireEvent.click(cprButton());
    expect(lastCommand(bar)).toMatchObject({ type: "setFlags" });
    fireEvent.click(screen.getByRole("button", { name: /^Record a rhythm analysis/u }));
    expect(lastCommand(bar)).toEqual({ type: "recordAnalysis" });
  });

  it("NT-09 the analysis row counts from the CPR start as it does for the other models", () => {
    const bar = renderBar({
      snapshot: snapshotWith("nonPerfusing", true),
      devices: [B8_DEVICE],
    });
    cprStartedAt(bar, NOW_MS - 65_000);

    const row = screen.getByRole("button", { name: /^Record a rhythm analysis/u });
    expect(row.dataset["phase"]).toBe("counting");
    expect(row.textContent).toBe("since analysis1:05");
  });
});

describe("MX-81 the analysis tile in the colours of its bar", () => {
  it("MX-81 draws the bar in the accent colour, the warn colour from 1:45 and the danger colour from 2:00", () => {
    expect(declarationsOf(DOCK, ".barFill").get("background-color")).toBe("var(--color-accent)");
    expect(
      declarationsOf(DOCK, '.analysis[data-phase="warn"] .barFill').get("background-color"),
    ).toBe("var(--color-warn)");
    expect(
      declarationsOf(DOCK, '.analysis[data-phase="due"] .barFill').get("background-color"),
    ).toBe("var(--color-danger)");
  });

  it("MX-81 says 'analysis now' in the danger colour, the warning and the due time in their colours, and mutes the time while CPR is off", () => {
    expect(declarationsOf(DOCK, '.analysis[data-phase="due"] .analysisCaption').get("color")).toBe(
      "var(--color-danger)",
    );
    expect(declarationsOf(DOCK, '.analysis[data-phase="warn"] .analysisTime').get("color")).toBe(
      "var(--color-warn)",
    );
    expect(declarationsOf(DOCK, '.analysis[data-phase="due"] .analysisTime').get("color")).toBe(
      "var(--color-danger)",
    );
    expect(declarationsOf(DOCK, '.analysis[data-phase="off"] .analysisTime').get("color")).toBe(
      "var(--color-muted)",
    );
  });

  it("MX-81 gives the paused card the warn tint and the resume button the ok edge", () => {
    expect(declarationsOf(DOCK, '.timeCard[data-state="paused"]').get("--time-tint")).toBe(
      "var(--color-warn-tint)",
    );
    expect(
      declarationsOf(DOCK, '.runSide[data-state="paused"] .runButton').get("border-color"),
    ).toBe("var(--color-ok)");
  });

  it("MX-81 makes one card with a hairline from 700 px and two cards below it", () => {
    expect(declarationsOf(DOCK, ".timeCard").get("display")).toBe("contents");
    expect(declarationsOf(DOCK, ".hairline").get("display")).toBe("none");
    const wide = parseRules(DOCK);
    const card = wide.filter((rule) => rule.selector === ".timeCard")[1];
    expect(card?.declarations.get("display")).toBe("flex");
    expect(
      wide.filter((rule) => rule.selector === ".hairline")[1]?.declarations.get("display"),
    ).toBe("block");
    expect(DOCK).toMatch(/@container \(min-width: 700px\)/u);
  });

  it("MX-80 tints CPR with the ok colour while it is on and the danger colour while it is needed", () => {
    expect(declarationsOf(DOCK, '.cpr[data-state="on"]').get("background-color")).toBe(
      "var(--color-ok-tint)",
    );
    expect(declarationsOf(DOCK, '.cpr[data-state="need"]').get("background-color")).toBe(
      "var(--color-danger-tint)",
    );
  });
});

describe("MX-80 + Record an event", () => {
  it("MX-80 reads '+ Event' below 700 px and '+ Record an event' from 700 px (699, 700)", () => {
    for (const [width, label] of [
      [390, "+ Event"],
      [699, "+ Event"],
      [700, "+ Record an event"],
      [1180, "+ Record an event"],
    ] as const) {
      renderBar({ width });
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
      cleanup();
    }
  });

  it("MX-80 shows the hint, opens the event dialog and has no last-entry cell or undo", () => {
    renderBar();
    expect(screen.getByText("drug · call · procedure")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.queryByText(/Last entry/u)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+ Event" }));
    expect(screen.getByRole("dialog", { name: "Record an event" })).toBeTruthy();
  });

  it("MX-80 RUN_STARTED_MS is before the first test instant", () => {
    expect(RUN_STARTED_MS).toBeLessThan(NOW_MS);
  });
});

describe("RS-04 the dock keeps its height and the run button its size", () => {
  const button = declarationsOf(DOCK, ".runButton");
  const tokens = declarationsOf(TOKENS, ":root");

  it("RS-04 keeps the run button 44 x 44 px", () => {
    expect(button.get("width")).toBe("var(--control-md)");
    expect(button.get("height")).toBe("var(--control-md)");
    expect(tokens.get("--control-md")).toBe("2.75rem");
  });

  it("RS-04 sizes the dock from --bar-height and does not shrink the button", () => {
    expect(declarationsOf(DOCK, ".dock").get("height")).toBe("var(--bar-height)");
    expect(button.get("flex-shrink")).toBe("0");
    expect(button.get("padding")).toBe("0");
  });

  it("MX-80 gives the phone dock four columns and sets the label of + Event one size smaller there, the usual size from 500 px", () => {
    expect(declarationsOf(DOCK, ".dock").get("grid-template-columns")).toBe(
      "minmax(0, 1fr) 5.25rem 6rem 4.75rem",
    );
    const rules = parseRules(DOCK).filter((rule) => rule.selector === ".eventSlot > button");
    expect(rules[0]?.declarations.get("font-size")).toBe("var(--font-size-label)");
    expect(rules[1]?.declarations.get("font-size")).toBe("var(--font-size-body)");
  });

  it("MX-80 shows the hint under the button from --split only, and the long label from 700 px", () => {
    expect(declarationsOf(DOCK, ".eventHint").get("display")).toBe("none");
    expect(DOCK).toMatch(/@media \(--split\) \{\s*\.eventHint \{\s*display: block;/u);
  });
});
