import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import {
  EcgPathologyPresetSchema,
  PatientSnapshotSchema,
  isStemiPreset,
} from "@openresus/protocol";
import type { InstructorCommand, PatientSnapshot } from "@openresus/protocol";

import { testSnapshot } from "../../../session/fixtures.test-support.js";
import { renderOnClient, rhythmAdvanced } from "../pacing/pacing.test-support.js";
import { PatientTab } from "../PatientTab.js";
import { stControlOf } from "./ischemia-model.js";

import type { FakeClient } from "../../client/fake-instructor-client.test-support.js";
import type { CommandOutcome } from "../../client/instructor-session-client.js";
import type { RenderOnClientOptions, RenderedOnClient } from "../pacing/pacing.test-support.js";

afterEach(() => {
  cleanup();
});

const NO_PATHOLOGY = { preset: "none", stMm: null, stage: null };
const COALESCE_MS = 300;

/** A pathology as the snapshot carries it (the previous value is the one before the change). */
function pathologyWire(
  preset: string,
  stMm: number | null,
  stage: string | null,
): Record<string, unknown> {
  return { preset, stMm, stage, sinceMs: 5_000, previous: NO_PATHOLOGY };
}

/** The generator of a rhythm that shows the pathology: sinus with the normal morphology. */
const SINUS_GENERATOR = { id: "sinus", params: { morphology: "normal" } };

/** A snapshot with the given pathology and rhythm generator. */
function snapshotOf(
  pathology: Record<string, unknown> = pathologyWire("none", null, null),
  generator: Record<string, unknown> = SINUS_GENERATOR,
  seq = 1,
): PatientSnapshot {
  const base = testSnapshot(seq);
  return PatientSnapshotSchema.parse({
    ...base,
    rhythm: { ...base.rhythm, generator },
    ecgPathology: { ...pathology, sinceMs: seq * 1_000 },
  });
}

/** The presets that have an ST range, with the stage a snapshot of them carries. */
const PRESETS_WITH_RANGE = EcgPathologyPresetSchema.options.flatMap((preset) => {
  const range = stControlOf(preset)?.range;
  return range === undefined
    ? []
    : [{ preset, stage: isStemiPreset(preset) ? "acute" : null, range }];
});

const STEMI = (stage = "acute", st = 4.5): PatientSnapshot =>
  snapshotOf(pathologyWire("stemiProximalLad", st, stage));

/** The run screen with "Advanced" opened, so the section "Myocardial ischemia" is on the screen (MX-32). */
function tab(options: RenderOnClientOptions = {}): RenderedOnClient {
  const rendered = renderOnClient(
    (fake, enabled) => (
      <PatientTab client={fake.client} rhythms={[]} presets={[]} enabled={enabled()} />
    ),
    { snapshot: snapshotOf(), ...options },
  );
  fireEvent.click(rhythmAdvanced());
  return rendered;
}

function section(): HTMLElement {
  return screen.getByRole("region", { name: /^(Myocardial ischemia|Ischemie myokardu)$/u });
}

function select(name: string): HTMLSelectElement {
  const found = within(section()).getByRole("combobox", { name });
  if (!(found instanceof HTMLSelectElement)) {
    throw new Error("expected a select");
  }
  return found;
}

function stepper(name: string | RegExp): HTMLElement {
  return within(section()).getByRole("group", { name });
}

function press(name: string | RegExp, button: "Increase" | "Decrease"): void {
  fireEvent.click(within(stepper(name)).getByRole("button", { name: button }));
}

/** Lets the promises of a sent command settle. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 8; turn += 1) {
    await Promise.resolve();
  }
}

function ecgCommands(fake: FakeClient): readonly InstructorCommand[] {
  return fake.commands.filter((command) => command.type === "setEcgPathology");
}

/** The commands a client keeps in flight. */
interface HeldCommands {
  /** Answers every held command, as accepted unless the test says otherwise. */
  readonly release: (outcome?: CommandOutcome) => void;
}

/** A client whose commands wait until the test lets them go. */
function holdCommands(fake: FakeClient): HeldCommands {
  const waiting: ((outcome: CommandOutcome) => void)[] = [];
  fake.client.send = (command): Promise<CommandOutcome> => {
    fake.commands.push(command);
    return new Promise<CommandOutcome>((resolve) => {
      waiting.push(resolve);
    });
  };
  return {
    release: (outcome: CommandOutcome = { ok: true }): void => {
      for (const resolve of waiting.splice(0)) {
        resolve(outcome);
      }
    },
  };
}

describe("MX-32 IschemiaSection pattern select (IC-02)", () => {
  it("IC-02 offers 'No ischemia' first, then STEMI (8), Equivalents (4) and NSTE (3) as option groups", () => {
    tab();

    const pattern = select("Pattern");
    const groups = [...pattern.querySelectorAll("optgroup")];
    expect(groups.map((group) => group.label)).toEqual(["STEMI", "Equivalents", "NSTE"]);
    expect(groups.map((group) => group.querySelectorAll("option").length)).toEqual([8, 4, 3]);
    expect(pattern.options[0]?.textContent).toBe("No ischemia");
    expect(pattern.options).toHaveLength(16);
    expect(pattern.value).toBe("none");
  });

  it("IC-02 sends the default ST value and the stage acute when a STEMI preset is chosen after 'No ischemia'", () => {
    const { fake } = tab();

    fireEvent.change(select("Pattern"), { target: { value: "stemiInferiorRca" } });

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiInferiorRca", stMm: 2, stage: "acute" },
    ]);
  });

  it("IC-02 keeps the current stage when a STEMI preset is chosen after a STEMI preset", () => {
    const { fake } = tab({ snapshot: STEMI("old") });

    fireEvent.change(select("Pattern"), { target: { value: "stemiPosterior" } });

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiPosterior", stMm: 2, stage: "old" },
    ]);
  });

  it("IC-02 sends the stage acute when a STEMI preset is chosen after an equivalent", () => {
    const { fake } = tab({ snapshot: snapshotOf(pathologyWire("deWinter", 2, null)) });

    fireEvent.change(select("Pattern"), { target: { value: "stemiAnteroseptal" } });

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiAnteroseptal", stMm: 3.5, stage: "acute" },
    ]);
  });

  it("IC-02 sends no ST value and no stage for a fixed preset and for 'No ischemia'", () => {
    const { fake } = tab({ snapshot: STEMI("evolved") });

    fireEvent.change(select("Pattern"), { target: { value: "wellensA" } });
    fireEvent.change(select("Pattern"), { target: { value: "none" } });

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "wellensA", stMm: null, stage: null },
      { type: "setEcgPathology", preset: "none", stMm: null, stage: null },
    ]);
  });
});

describe("MX-32 IschemiaSection ST value (IC-03)", () => {
  it("IC-03 shows 'Elevation ST (V3)' with '4.5 mm' for a STEMI preset and 'ST depression' for the others", () => {
    tab({ snapshot: STEMI() });

    expect(stepper("ST elevation (V3)")).toBeTruthy();
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();

    cleanup();
    tab({ snapshot: snapshotOf(pathologyWire("nsteInferior", 1, null)) });
    expect(stepper("ST depression (aVF)")).toBeTruthy();
  });

  it("IC-03 labels the stepper in Czech with the decimal comma", () => {
    tab({ snapshot: snapshotOf(pathologyWire("deWinter", 2, null)), locale: "cs" });

    expect(
      within(stepper("Deprese ST (V3)")).getByRole("button", { name: "Hodnota 2,0 mm" }),
    ).toBeTruthy();
    expect(within(section()).getByText("Deprese ST (V3)")).toBeTruthy();
  });

  it("IC-03 has no ST control for 'No ischemia' and the fixed presets", () => {
    tab();
    expect(
      within(section()).queryByRole("group", {
        name: /^(ST (elevation|depression)|Elevace ST|Deprese ST)/u,
      }),
    ).toBeNull();

    cleanup();
    tab({ snapshot: snapshotOf(pathologyWire("hyperacuteT", null, null)) });
    expect(
      within(section()).queryByRole("group", {
        name: /^(ST (elevation|depression)|Elevace ST|Deprese ST)/u,
      }),
    ).toBeNull();
    expect(select("Pattern")).toBeTruthy();
    expect(within(section()).queryByRole("combobox", { name: "Stage" })).toBeNull();
  });

  it("IC-03 shows a pressed value at once and sends the last value of the presses after 300 ms", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });

    press("ST elevation (V3)", "Increase");
    press("ST elevation (V3)", "Increase");
    press("ST elevation (V3)", "Increase");
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 6.0 mm" }),
    ).toBeTruthy();
    expect(ecgCommands(fake)).toHaveLength(0);

    harness.clock.advanceBy(COALESCE_MS - 1);
    expect(ecgCommands(fake)).toHaveLength(0);
    harness.clock.advanceBy(1);
    await settle();

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 6, stage: "acute" },
    ]);
  });

  it("IC-03 keeps the pressed value until the snapshot carries it, then follows the snapshot", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });

    press("ST elevation (V3)", "Decrease");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();
    harness.clock.advanceBy(1_000);
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.0 mm" }),
    ).toBeTruthy();

    fake.setSnapshot(STEMI("acute", 4));
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.0 mm" }),
    ).toBeTruthy();
    fake.setSnapshot(STEMI("acute", 7));
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 7.0 mm" }),
    ).toBeTruthy();
  });

  it("IC-03 drops the pressed value 3 s after the acknowledgement when the snapshot never carries it", async () => {
    const { harness } = tab({ snapshot: STEMI() });

    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 5.0 mm" }),
    ).toBeTruthy();
    harness.clock.advanceBy(3_000);

    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();
  });

  it("IC-03 and IC-05 go back to the snapshot value when the session refuses the value", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });
    fake.outcome = { ok: false, error: "invalidPayload" };

    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();

    expect(ecgCommands(fake)).toHaveLength(1);
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();
    expect(screen.getByText("The training refused the change.")).toBeTruthy();
  });

  it("IC-03 presses that go on past the 3 s after an acknowledgement still send their last value and keep showing it", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });
    const value = (mm: string): HTMLElement =>
      within(stepper("ST elevation (V3)")).getByRole("button", { name: `Value ${mm} mm` });

    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();
    expect(ecgCommands(fake)).toHaveLength(1);
    harness.clock.advanceBy(100);
    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(100);
    fake.setSnapshot(snapshotOf(pathologyWire("stemiProximalLad", 5, "acute"), SINUS_GENERATOR, 2));
    // 18 presses 170 ms apart (nine up to 10.0 mm, nine back to 5.5 mm) run past 3 s after the acknowledgement.
    for (let index = 0; index < 18; index += 1) {
      harness.clock.advanceBy(170);
      press("ST elevation (V3)", index < 9 ? "Increase" : "Decrease");
    }
    expect(value("5.5")).toBeTruthy();
    expect(ecgCommands(fake)).toHaveLength(1);

    harness.clock.advanceBy(COALESCE_MS);
    await settle();

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 5, stage: "acute" },
      { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 5.5, stage: "acute" },
    ]);
    expect(value("5.5")).toBeTruthy();
  });

  it("IC-03 a press back to the old value is sent while the snapshot of the earlier send has not arrived", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });

    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();
    harness.clock.advanceBy(50);
    press("ST elevation (V3)", "Decrease");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 5, stage: "acute" },
      { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 4.5, stage: "acute" },
    ]);
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();
    fake.setSnapshot(snapshotOf(pathologyWire("stemiProximalLad", 5, "acute"), SINUS_GENERATOR, 2));
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();
    fake.setSnapshot(
      snapshotOf(pathologyWire("stemiProximalLad", 4.5, "acute"), SINUS_GENERATOR, 3),
    );
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();
  });

  it("IC-03 a refusal of an earlier value does not drop a newer press that is not sent yet", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });
    const held = holdCommands(fake);

    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();
    expect(ecgCommands(fake)).toHaveLength(1);
    press("ST elevation (V3)", "Increase");
    held.release({ ok: false, error: "invalidPayload" });
    await settle();

    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 5.5 mm" }),
    ).toBeTruthy();
    harness.clock.advanceBy(COALESCE_MS);
    await settle();
    expect(
      ecgCommands(fake).map((command) => command.type === "setEcgPathology" && command.stMm),
    ).toEqual([5, 5.5]);
  });

  it("IC-03 steps every preset with an ST range from its minimum and from its maximum, and stops at both ends", async () => {
    const withRange = PRESETS_WITH_RANGE;
    for (const { preset, stage, range } of withRange) {
      for (const edge of ["min", "max"] as const) {
        const start = edge === "min" ? range.minMm : range.maxMm;
        const { fake, harness } = tab({
          snapshot: snapshotOf(pathologyWire(preset, start, stage)),
        });
        const group = stepper(/^(ST (elevation|depression))/u);
        const decrease = within(group).getByRole("button", { name: "Decrease" });
        const increase = within(group).getByRole("button", { name: "Increase" });
        expect(decrease.hasAttribute("disabled")).toBe(edge === "min");
        expect(increase.hasAttribute("disabled")).toBe(edge === "max");
        fireEvent.click(edge === "min" ? increase : decrease);
        harness.clock.advanceBy(COALESCE_MS);
        await settle();
        const stepped = edge === "min" ? start + range.stepMm : start - range.stepMm;
        expect(ecgCommands(fake)).toEqual([
          { type: "setEcgPathology", preset, stMm: stepped, stage },
        ]);
        cleanup();
      }
    }
  });

  it("IC-03 disables minus at the minimum and plus at the maximum", () => {
    tab({ snapshot: STEMI("acute", 0.5) });
    const minus = within(stepper("ST elevation (V3)")).getByRole("button", { name: "Decrease" });
    expect(minus.hasAttribute("disabled")).toBe(true);
    expect(
      within(stepper("ST elevation (V3)"))
        .getByRole("button", { name: "Increase" })
        .hasAttribute("disabled"),
    ).toBe(false);

    cleanup();
    tab({ snapshot: STEMI("acute", 10) });
    expect(
      within(stepper("ST elevation (V3)"))
        .getByRole("button", { name: "Increase" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("IC-03 ends at 5 mm for an NSTE preset and moves in steps of 0.5 mm", async () => {
    const { fake, harness } = tab({
      snapshot: snapshotOf(pathologyWire("diffuseSubendocardial", 4.5, null)),
    });

    press("ST depression (V5)", "Increase");
    expect(
      within(stepper("ST depression (V5)"))
        .getByRole("button", { name: "Increase" })
        .hasAttribute("disabled"),
    ).toBe(true);
    harness.clock.advanceBy(COALESCE_MS);
    await settle();

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "diffuseSubendocardial", stMm: 5, stage: null },
    ]);
  });

  it("IC-03 sends nothing when the presses end on the value of the snapshot", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });

    press("ST elevation (V3)", "Increase");
    press("ST elevation (V3)", "Decrease");
    harness.clock.advanceBy(COALESCE_MS);
    await settle();

    expect(ecgCommands(fake)).toHaveLength(0);
    expect(
      within(stepper("ST elevation (V3)")).getByRole("button", { name: "Value 4.5 mm" }),
    ).toBeTruthy();
  });

  it("IC-03 drops a pressed value when the preset changes before it was sent", () => {
    const { fake, harness } = tab({ snapshot: STEMI() });

    press("ST elevation (V3)", "Increase");
    fake.setSnapshot(
      snapshotOf(pathologyWire("stemiAnteroseptal", 3.5, "acute"), SINUS_GENERATOR, 2),
    );
    harness.clock.advanceBy(COALESCE_MS);

    expect(ecgCommands(fake)).toHaveLength(0);
    expect(
      within(stepper("ST elevation (V2)")).getByRole("button", { name: "Value 3.5 mm" }),
    ).toBeTruthy();
  });
});

describe("MX-32 IschemiaSection stage (IC-04)", () => {
  it("IC-04 offers the five stages for a STEMI preset, in the order Pattern, ST value, Stage", () => {
    tab({ snapshot: STEMI("evolved") });

    const stage = select("Stage");
    expect([...stage.options].map((option) => option.textContent)).toEqual([
      "Hyperacute",
      "Acute",
      "Evolved (Q, T inversion)",
      "Old (Q only)",
      "Reperfused",
    ]);
    expect(stage.value).toBe("evolved");
    const order = [select("Pattern"), stepper("ST elevation (V3)"), stage];
    for (const [index, element] of order.entries()) {
      const next = order[index + 1];
      if (next !== undefined) {
        expect(element.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(
          0,
        );
      }
    }
  });

  it("IC-04 sends the current preset and ST value with the chosen stage", () => {
    const { fake } = tab({ snapshot: STEMI("acute", 6) });

    fireEvent.change(select("Stage"), { target: { value: "reperfused" } });

    expect(ecgCommands(fake)).toEqual([
      { type: "setEcgPathology", preset: "stemiProximalLad", stMm: 6, stage: "reperfused" },
    ]);
  });

  it("IC-04 offers no stage for 'No ischemia', an equivalent and an NSTE preset", () => {
    for (const snapshot of [
      snapshotOf(),
      snapshotOf(pathologyWire("deWinter", 2, null)),
      snapshotOf(pathologyWire("nsteInferior", 1, null)),
    ]) {
      tab({ snapshot });
      expect(within(section()).queryByRole("combobox", { name: "Stage" })).toBeNull();
      cleanup();
    }
  });
});

describe("MX-32 IschemiaSection snapshot and refusal (IC-05)", () => {
  it("IC-05 shows the current pathology of the snapshot, not the previous one", () => {
    const wire = pathologyWire("stemiProximalLad", 4.5, "acute");
    tab({
      snapshot: snapshotOf({ ...wire, previous: { preset: "wellensA", stMm: null, stage: null } }),
    });

    expect(select("Pattern").value).toBe("stemiProximalLad");
  });

  it("IC-05 follows a new snapshot", () => {
    const { fake } = tab();
    expect(select("Pattern").value).toBe("none");

    fake.setSnapshot(snapshotOf(pathologyWire("wellensB", null, null), SINUS_GENERATOR, 2));

    expect(select("Pattern").value).toBe("wellensB");
  });

  it("IC-05 shows a refusal as for the other patient commands and changes nothing", async () => {
    const { fake } = tab();
    fake.outcome = { ok: false, error: "invalidPayload" };

    fireEvent.change(select("Pattern"), { target: { value: "stemiPosterior" } });
    await settle();

    expect(ecgCommands(fake)).toHaveLength(1);
    expect(screen.getByText("The training refused the change.")).toBeTruthy();
    expect(select("Pattern").value).toBe("none");
  });
});

describe("MX-32 IschemiaSection rhythm hint (IC-06)", () => {
  const VT = { id: "ventricular", params: {} };

  it("IC-06 says 'not shown' in the hint under the controls", () => {
    tab({ snapshot: snapshotOf(pathologyWire("stemiProximalLad", 4.5, "acute"), VT) });

    expect(within(section()).getByText("Not shown with the current rhythm.")).toBeTruthy();
  });

  it("IC-06 words the hint in Czech", () => {
    tab({
      snapshot: snapshotOf(pathologyWire("wellensA", null, null), VT),
      locale: "cs",
    });

    expect(within(section()).getByText("U aktuálního rytmu se neprojeví.")).toBeTruthy();
  });

  it("IC-06 shows no hint while the rhythm shows the pathology, and none for 'No ischemia'", () => {
    tab({ snapshot: STEMI() });
    expect(within(section()).queryByText("Not shown with the current rhythm.")).toBeNull();

    cleanup();
    tab({ snapshot: snapshotOf(pathologyWire("none", null, null), VT) });
    expect(within(section()).queryByText("Not shown with the current rhythm.")).toBeNull();
  });

  it("links the hint to the controls with aria-describedby, after the controls", () => {
    tab({ snapshot: snapshotOf(pathologyWire("stemiProximalLad", 4.5, "acute"), VT) });

    const hint = within(section()).getByText("Not shown with the current rhythm.");
    expect(hint.id).not.toBe("");
    for (const control of [select("Pattern"), stepper("ST elevation (V3)"), select("Stage")]) {
      expect(control.getAttribute("aria-describedby")).toBe(hint.id);
      expect(control.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    }
  });
});

describe("MX-32 IschemiaSection states (IC-07)", () => {
  it("IC-07 MX-36 not joined: the disclosure still opens, every control is disabled", () => {
    const rendered = tab({ snapshot: STEMI() });
    rendered.setEnabled(false);

    expect(rhythmAdvanced().getAttribute("aria-expanded")).toBe("true");
    expect(select("Pattern").disabled).toBe(true);
    expect(select("Stage").disabled).toBe(true);
    for (const button of within(stepper("ST elevation (V3)")).getAllByRole("button")) {
      expect(button.hasAttribute("disabled")).toBe(true);
    }
  });

  it("IC-07 no snapshot yet: the controls are disabled and there is no ST value", () => {
    tab({ snapshot: undefined });

    expect(select("Pattern").disabled).toBe(true);
    expect(
      within(section()).queryByRole("group", {
        name: /^(ST (elevation|depression)|Elevace ST|Deprese ST)/u,
      }),
    ).toBeNull();
  });

  it("IC-07 a command in flight disables the two selects with aria-busy and leaves the stepper usable", async () => {
    const { fake, harness } = tab({ snapshot: STEMI() });
    const held = holdCommands(fake);

    fireEvent.change(select("Pattern"), { target: { value: "stemiPosterior" } });

    expect(select("Pattern").disabled).toBe(true);
    expect(select("Pattern").getAttribute("aria-busy")).toBe("true");
    expect(select("Stage").disabled).toBe(true);
    expect(select("Stage").getAttribute("aria-busy")).toBe("true");
    const increase = within(stepper("ST elevation (V3)")).getByRole("button", { name: "Increase" });
    expect(increase.hasAttribute("disabled")).toBe(false);
    press("ST elevation (V3)", "Increase");
    harness.clock.advanceBy(COALESCE_MS);
    expect(ecgCommands(fake)).toHaveLength(2);

    held.release();
    await settle();

    expect(select("Pattern").disabled).toBe(false);
    expect(select("Pattern").getAttribute("aria-busy")).toBe("false");
  });
});

describe("MX-32 IschemiaSection accessibility", () => {
  it("gives the selects visible labels and the stepper a visible label and an accessible name", () => {
    tab({ snapshot: STEMI() });

    expect(within(section()).getByLabelText("Pattern")).toBe(select("Pattern"));
    expect(within(section()).getByLabelText("Stage")).toBe(select("Stage"));
    expect(within(section()).getByText("ST elevation (V3)").getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(stepper("ST elevation (V3)").getAttribute("role")).toBe("group");
  });
});
