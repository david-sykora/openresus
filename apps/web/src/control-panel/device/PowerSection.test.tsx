import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { MonitorConditionsView } from "@openresus/protocol";

import { TranslatorContext } from "../../i18n/translator-context.js";
import { PowerSection } from "./PowerSection.js";

import type { ReportedPower } from "./reported-power.js";

afterEach(cleanup);

const TWO_WELLS: MonitorConditionsView = {
  batteries: [
    { slot: "well1", level: 84 },
    { slot: "well2", level: "absent" },
  ],
};

function power(conditions: MonitorConditionsView, reported: ReportedPower, mains?: boolean): void {
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale: "en", catalogues })}>
      <PowerSection
        conditions={conditions}
        reported={reported}
        slotLabelKeys={{
          well1: "controlPanel.device.battery1",
          well2: "controlPanel.device.battery2",
        }}
        disabled={false}
        busy={false}
        levelHints
        mains={mains}
        onBattery={vi.fn()}
        onMains={vi.fn()}
      />
    </TranslatorContext.Provider>
  ));
}

function selectValue(label: string): string {
  const select = screen.getByLabelText(label);
  return select instanceof HTMLSelectElement ? select.value : "";
}

describe("power column: what the device reports", () => {
  it("DV-04 shows the level the device reports under the level that was set, so a drain is visible", () => {
    power(TWO_WELLS, {
      batteries: [
        { slot: "well1", level: { kind: "charged", chargePercent: 61.8 } },
        { slot: "well2", level: { kind: "absent" } },
      ],
    });
    expect(selectValue("Battery 1")).toBe("84");
    expect(screen.getByText("Device reports: 61 %")).toBeTruthy();
    expect(screen.getByText("Device reports: absent")).toBeTruthy();
  });

  it("DV-04 describes each select with the reported level of its own slot", () => {
    power(TWO_WELLS, {
      batteries: [{ slot: "well2", level: { kind: "faulty" } }],
    });
    const first = screen.getByLabelText("Battery 1");
    const second = screen.getByLabelText("Battery 2");
    expect(first.getAttribute("aria-describedby")).toBeNull();
    const describedBy = second.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(describedBy)?.textContent).toBe("Device reports: faulty");
  });

  it("DV-04 shows no reported line while the device reports nothing", () => {
    power(TWO_WELLS, { batteries: [] });
    expect(screen.queryByText(/Device reports/u)).toBeNull();
    expect(screen.getByLabelText("Battery 1").getAttribute("aria-describedby")).toBeNull();
  });

  it("DV-04 shows the mains state a MonitorC3 reports under the switch, beside the state that was set", () => {
    power({ ...TWO_WELLS, mains: true }, { batteries: [], mains: false });
    expect(screen.getByRole("switch", { name: "Mains" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Device reports: mains disconnected")).toBeTruthy();
    cleanup();
    power({ ...TWO_WELLS, mains: false }, { batteries: [], mains: true });
    expect(screen.getByText("Device reports: mains connected")).toBeTruthy();
  });

  it("DV-04 shows no mains line for a model whose status does not report mains", () => {
    power({ ...TWO_WELLS, mains: true }, { batteries: [] });
    expect(screen.queryByText(/mains (connected|disconnected)/u)).toBeNull();
  });

  it("OQ-2600 G1-PWR-003 G1-PLT-080 hides the Mains switch and the line under it for a model without mains, and keeps the batteries", () => {
    power({ ...TWO_WELLS, mains: true }, { batteries: [], mains: true }, false);
    expect(screen.queryByRole("switch", { name: "Mains" })).toBeNull();
    expect(screen.queryByText(/mains (connected|disconnected)/u)).toBeNull();
    expect(screen.getByLabelText("Battery 1")).toBeTruthy();
  });

  it("OQ-2600 G1-PWR-003 shows no power card for a model with neither a battery slot nor mains", () => {
    power({ batteries: [] }, { batteries: [] }, false);
    expect(screen.queryByText("Power")).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("OQ-2600 keeps the Mains switch of every other model, with or without batteries", () => {
    power({ batteries: [] }, { batteries: [] }, true);
    expect(screen.getByRole("switch", { name: "Mains" })).toBeTruthy();
    cleanup();
    power({ batteries: [] }, { batteries: [] });
    expect(screen.getByRole("switch", { name: "Mains" })).toBeTruthy();
    expect(screen.getByText("Power")).toBeTruthy();
  });
});
