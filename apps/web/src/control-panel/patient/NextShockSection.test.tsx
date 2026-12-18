import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PresetSummarySchema, RhythmSummarySchema, ShockOutcomeSchema } from "@openresus/protocol";

import { renderWithCatalogues } from "../../i18n/catalogues.test-support.js";
import { NextShockSection } from "./NextShockSection.js";

import type { NextShockSectionProps } from "./NextShockSection.js";

afterEach(() => {
  cleanup();
});

const RHYTHMS = [
  RhythmSummarySchema.parse({
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  }),
];
const PRESETS = [
  PresetSummarySchema.parse({ id: "rosc", labelKey: "physiology.preset.rosc" }),
  PresetSummarySchema.parse({ id: "worsening", labelKey: "physiology.preset.worsening" }),
];

function section(props: Partial<NextShockSectionProps>): void {
  renderWithCatalogues(() => (
    <NextShockSection
      rhythms={RHYTHMS}
      presets={PRESETS}
      outcome={null}
      disabled={false}
      busy={false}
      onSet={() => undefined}
      {...props}
    />
  ));
}

function select(): HTMLSelectElement {
  const found = screen.getByRole("combobox", { name: "Outcome of the next shock" });
  if (!(found instanceof HTMLSelectElement)) {
    throw new Error("expected a select");
  }
  return found;
}

describe("NextShockSection", () => {
  it("SO-08 offers no change, the presets without worsening and the rhythms with their rate", () => {
    section({});

    const options = [...select().options].map((option) => option.textContent);
    expect(options).toEqual([
      "No change",
      "Return of spontaneous circulation",
      "Sinus rhythm 80/min",
    ]);
    expect(select().value).toBe("none");
  });

  it("SO-08 shows no preview and no cancel link while nothing is armed", () => {
    section({});

    expect(screen.queryByText(/applies to one shock only/u)).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("SO-08 shows the armed preset in the select with the preview and the cancel link", () => {
    section({ outcome: ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" }) });

    expect(select().value).toBe("preset:rosc");
    expect(
      screen.getByText("→ Return of spontaneous circulation (applies to one shock only)"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("SO-08 shows the armed rhythm with its rate", () => {
    section({ outcome: ShockOutcomeSchema.parse({ kind: "rhythm", rhythmId: "sinus" }) });

    expect(select().value).toBe("rhythm:sinus");
    expect(screen.getByText("→ Sinus rhythm 80/min (applies to one shock only)")).toBeTruthy();
  });

  it("SO-08 sends the chosen preset or rhythm", () => {
    const onSet = vi.fn();
    section({ onSet });

    fireEvent.change(select(), { target: { value: "rhythm:sinus" } });
    fireEvent.change(select(), { target: { value: "preset:rosc" } });

    expect(onSet).toHaveBeenNthCalledWith(1, { kind: "rhythm", rhythmId: "sinus", rateBpm: 80 });
    expect(onSet).toHaveBeenNthCalledWith(2, { kind: "preset", presetId: "rosc" });
  });

  it("SO-08 sends null when no change is chosen and when Cancel is pressed", () => {
    const onSet = vi.fn();
    section({ onSet, outcome: ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" }) });

    fireEvent.change(select(), { target: { value: "none" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onSet).toHaveBeenCalledTimes(2);
    expect(onSet).toHaveBeenNthCalledWith(1, null);
    expect(onSet).toHaveBeenNthCalledWith(2, null);
  });

  it("SO-08 shows what the server says again after a choice that was not applied", () => {
    section({});

    fireEvent.change(select(), { target: { value: "rhythm:sinus" } });

    expect(select().value).toBe("none");
  });

  it("SO-08 disables the select and the link while not joined", () => {
    section({
      disabled: true,
      outcome: ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" }),
    });

    expect(select().disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Cancel" }).hasAttribute("disabled")).toBe(true);
  });

  it("SO-08 disables the select and the link and sets aria-busy while a command is in flight", () => {
    section({
      busy: true,
      outcome: ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" }),
    });

    expect(select().disabled).toBe(true);
    expect(select().getAttribute("aria-busy")).toBe("true");
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel.hasAttribute("disabled")).toBe(true);
    expect(cancel.getAttribute("aria-busy")).toBe("true");
  });
});
