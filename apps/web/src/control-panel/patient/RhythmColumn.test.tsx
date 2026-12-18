import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { RhythmSummarySchema } from "@openresus/protocol";
import type { InstructorCommand, RhythmSummary } from "@openresus/protocol";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { PacingDialogStateContext, createPacingDialogState } from "../shell/pacing-dialog-state.js";
import TARGET_CSS from "./pacing/pacing.module.css?raw";
import { renderOnClient, rhythmAdvanced, snapshotOf } from "./pacing/pacing.test-support.js";
import { PatientTab } from "./PatientTab.js";

import type { FakeClient } from "../client/fake-instructor-client.test-support.js";
import type { CommandOutcome } from "../client/instructor-session-client.js";
import type { PacingDialogState } from "../shell/pacing-dialog-state.js";
import type { RenderOnClientOptions, RenderedOnClient } from "./pacing/pacing.test-support.js";

afterEach(() => {
  cleanup();
});

const RHYTHMS: readonly RhythmSummary[] = [
  RhythmSummarySchema.parse({
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  }),
  RhythmSummarySchema.parse({
    id: "vf-coarse",
    labelKey: "physiology.rhythm.vfCoarse",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  }),
];

/** A rendered rhythm column with the state of the Pacing dialog of its run screen. */
interface RenderedColumn extends RenderedOnClient {
  readonly pacing: PacingDialogState;
}

/** The rhythm column with the catalogue above and a run-screen state for the dialog. */
function column(options: RenderOnClientOptions = {}): RenderedColumn {
  const pacing = createPacingDialogState();
  const rendered = renderOnClient(
    (fake, enabled) => (
      <PacingDialogStateContext.Provider value={pacing}>
        <PatientTab client={fake.client} rhythms={RHYTHMS} presets={[]} enabled={enabled()} />
      </PacingDialogStateContext.Provider>
    ),
    { snapshot: snapshotOf(), ...options },
  );
  return { ...rendered, pacing };
}

/** Lets the promises of a sent command settle. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 8; turn += 1) {
    await Promise.resolve();
  }
}

function change(): HTMLElement {
  return screen.getByRole("button", { name: /^Change( rhythm)?(?!\w)/u });
}

const advanced = rhythmAdvanced;

function sent(fake: FakeClient): readonly InstructorCommand[] {
  return fake.commands;
}

/** A client whose commands wait until the test answers them. */
function holdCommands(fake: FakeClient): (outcome?: CommandOutcome) => void {
  const waiting: ((outcome: CommandOutcome) => void)[] = [];
  fake.client.send = (command): Promise<CommandOutcome> => {
    fake.commands.push(command);
    return new Promise<CommandOutcome>((resolve) => {
      waiting.push(resolve);
    });
  };
  return (outcome: CommandOutcome = { ok: true }): void => {
    for (const resolve of waiting.splice(0)) {
      resolve(outcome);
    }
  };
}

describe("rhythm column states (MX-36)", () => {
  it("MX-36 not joined: every control of the column is disabled, the disclosures still open and close", () => {
    const { setEnabled } = column();
    fireEvent.click(change());
    fireEvent.click(advanced());

    setEnabled(false);

    for (const tile of within(screen.getByRole("group", { name: "Change rhythm" })).getAllByRole(
      "button",
    )) {
      expect(tile.hasAttribute("disabled")).toBe(true);
    }
    for (const radio of screen.getAllByRole("radio", { name: /^(Stable|Unstable)$/u })) {
      expect(radio.hasAttribute("disabled")).toBe(true);
    }
    expect(
      screen.getByRole("combobox", { name: "Outcome of the next shock" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByRole("combobox", { name: "Pattern" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(change());
    expect(change().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(change());
    expect(change().getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(advanced());
    expect(advanced().getAttribute("aria-expanded")).toBe("false");
  });

  it("MX-36 a rhythm command in flight disables the tiles and the state control and marks the current tile aria-busy", async () => {
    const { fake } = column();
    const release = holdCommands(fake);
    fireEvent.click(change());
    const quick = screen.getByRole("group", { name: "Change rhythm" });

    fireEvent.click(within(quick).getByRole("button", { name: /^Ventricular fibrillation/u }));
    await settle();

    const sinus = within(quick).getByRole("button", { name: /^Sinus rhythm/u });
    expect(sinus.hasAttribute("disabled")).toBe(true);
    expect(sinus.getAttribute("aria-busy")).toBe("true");
    expect(
      within(quick)
        .getByRole("button", { name: /^Ventricular/u })
        .getAttribute("aria-busy"),
    ).toBeNull();
    for (const radio of screen.getAllByRole("radio", { name: /^(Stable|Unstable)$/u })) {
      expect(radio.hasAttribute("disabled")).toBe(true);
    }
    expect(
      within(quick).getByRole("button", { name: "All rhythms…" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(sent(fake)).toEqual([{ type: "setRhythm", rhythmId: "vf-coarse" }]);

    release();
    await settle();

    expect(sinus.hasAttribute("disabled")).toBe(false);
    expect(sinus.getAttribute("aria-busy")).toBeNull();
  });
});

describe("Pacing row (MX-32)", () => {
  it("MX-32 MX-33 opens the Pacing dialog state with a tap and never opens it by itself", () => {
    const { pacing, fake } = column();
    fireEvent.click(advanced());
    expect(pacing.open()).toBe(false);
    fake.setStatuses([]);
    expect(pacing.open()).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /^Pacing · threshold/u }));

    expect(pacing.open()).toBe(true);
  });

  it("MX-32 MX-36 the row stays usable while the panel is not joined", () => {
    const { pacing, setEnabled } = column();
    fireEvent.click(advanced());
    setEnabled(false);

    const row = screen.getByRole("button", { name: /^Pacing · threshold/u });
    expect(row.hasAttribute("disabled")).toBe(false);
    fireEvent.click(row);

    expect(pacing.open()).toBe(true);
  });

  it("MX-32 draws the row at least --target-min high", () => {
    expect(declarationsOf(TARGET_CSS, ".summaryRow").get("min-height")).toBe("var(--target-min)");
  });
});

describe("rhythm column below 700 px (MX-30)", () => {
  it("MX-30 below 700 px the bar becomes the button Change and Advanced stays a disclosure", () => {
    renderOnClient(
      (fake, enabled) => (
        <PatientTab client={fake.client} rhythms={RHYTHMS} presets={[]} enabled={enabled()} />
      ),
      { snapshot: snapshotOf() },
    );

    const button = screen.getByRole("button", { name: "Change" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(
      within(screen.getByRole("region", { name: "Patient rhythm" })).getByRole("button", {
        name: "Change",
      }),
    ).toBe(button);
    expect(advanced().getAttribute("aria-expanded")).toBe("false");
  });
});
