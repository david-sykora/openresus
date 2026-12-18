import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionTimeMsSchema } from "@openresus/protocol";
import type { PatientTrends } from "@openresus/protocol";

import { renderWithCatalogues } from "../../i18n/catalogues.test-support.js";
import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { UnitsContext, createUnitsStore } from "../shell/units-store.js";
import { UnitsDialog } from "../shell/UnitsDialog.js";
import { CHANGE_TIME_STORAGE_KEY } from "./change-time.js";
import CHANNEL_CSS from "./desk-channel.module.css?raw";
import BAR_CSS from "./desk-draft-bar.module.css?raw";
import DESK_CSS from "./desk.module.css?raw";
import {
  PHONE,
  RHYTHMS,
  TABLET,
  VF,
  channel,
  desk,
  noPulse,
  openAdvanced,
  region,
  slider,
  snapshotWith,
  vitalsSent,
} from "./desk.test-support.js";
import { renderOnClient } from "./pacing/pacing.test-support.js";
import { PatientTab } from "./PatientTab.js";

import type { KeyValueStore } from "../../services/app-services.js";

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
});

describe("mixing desk header (MX-38, MX-39)", () => {
  it("MX-38 replaces the vital rows with the desk: the title, Change over, Advanced and the six channels", () => {
    desk();
    expect(within(region()).getByRole("heading", { level: 2, name: "Vital signs" })).toBeTruthy();
    expect(within(region()).getByRole("combobox", { name: "Change over" })).toBeTruthy();
    expect(within(region()).getByRole("button", { name: "Advanced" })).toBeTruthy();
    const names = within(region())
      .getAllByRole("group")
      .filter((group) => group.hasAttribute("data-key"))
      .map((group) => group.getAttribute("aria-label"));
    expect(names).toEqual(["HR", "SpO2", "NIBP", "EtCO2", "RR", "Temp"]);
    expect(
      within(region()).queryByRole("radiogroup", { name: "State of the vital signs" }),
    ).toBeNull();
    expect(within(region()).queryByRole("button", { name: /Deepen shock|Ease shock/u })).toBeNull();
  });

  it("MX-38 gives the heading row the heading style: 18 px bold, at least 32 px high", () => {
    const head = declarationsOf(DESK_CSS, ".head");
    expect(head.get("min-height")).toBe("2rem");
    expect(head.get("justify-content")).toBe("space-between");
    expect(head.get("align-items")).toBe("center");
    const title = declarationsOf(DESK_CSS, ".title");
    expect(title.get("font-size")).toBe("var(--font-size-heading)");
    expect(title.get("font-weight")).toBe("700");
  });

  it("MX-39 shows the change time stored in this browser and sends the stored time with the next vital", async () => {
    const rendered = desk();
    expect(
      within(region()).getByRole<HTMLSelectElement>("combobox", { name: "Change over" }).value,
    ).toBe("0");
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "60000" },
    });
    expect(rendered.harness.services.localStore.getItem(CHANGE_TIME_STORAGE_KEY)).toBe("60000");
    fireEvent.click(within(channel("SpO2")).getByRole("button", { name: "Decrease SpO2" }));
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 97 }, transitionMs: 60_000 },
      ]);
    });
  });
});

describe("mixing desk channels (MX-40, MX-47)", () => {
  it("MX-40 draws each channel with its name, the value as a button and the note under it", () => {
    desk();
    const hr = channel("HR");
    expect(within(hr).getByText("HR")).toBeTruthy();
    expect(within(hr).getByRole("button", { name: "Enter HR, 80 /min" }).textContent).toBe("80");
    expect(within(hr).getByText("/min")).toBeTruthy();
    const bp = channel("NIBP");
    expect(within(bp).getByRole("button", { name: "Enter NIBP, 120/80 mmHg" }).textContent).toBe(
      "120/80",
    );
    expect(within(bp).getByText("mmHg · MAP 93")).toBeTruthy();
    expect(within(bp).getAllByRole("slider")).toHaveLength(2);
    expect(within(bp).getAllByRole("button", { name: /Decrease|Increase/u })).toHaveLength(2);
    expect(within(bp).getByText("S")).toBeTruthy();
    expect(within(bp).getByText("D")).toBeTruthy();
  });

  it("MX-40 MX-51 colours the names of HR, SpO2 and EtCO2 and keeps the others in the text colour", () => {
    desk();
    expect(declarationsOf(CHANNEL_CSS, '.name[data-tone="hr"]').get("color")).toBe(
      "var(--color-vital-hr)",
    );
    expect(declarationsOf(CHANNEL_CSS, '.name[data-tone="spo2"]').get("color")).toBe(
      "var(--color-vital-spo2)",
    );
    expect(declarationsOf(CHANNEL_CSS, '.name[data-tone="co2"]').get("color")).toBe(
      "var(--color-vital-co2)",
    );
    expect(declarationsOf(CHANNEL_CSS, ".name").get("color")).toBe("var(--color-text)");
    const tones = [...region().querySelectorAll("[data-tone]")]
      .filter((element) => element.className.includes("name"))
      .map((element) => element.getAttribute("data-tone"));
    expect(tones).toEqual(["hr", "spo2", "neutral", "co2", "neutral", "neutral"]);
  });

  it("MX-47 names the sliders '<name> <unit>', the value buttons and the steps and reaches the sliders by Tab in channel order", () => {
    desk();
    const sliders = within(region()).getAllByRole("slider");
    expect(sliders.map((item) => item.getAttribute("aria-label"))).toEqual([
      "HR /min",
      "SpO2 %",
      "Systolic mmHg",
      "Diastolic mmHg",
      "EtCO2 mmHg",
      "RR /min",
      "Temp °C",
    ]);
    expect(sliders.map((item) => item.getAttribute("tabindex"))).toEqual(Array(7).fill("0"));
    expect(slider("SpO2 %").getAttribute("aria-valuetext")).toBe("98 %");
    expect(slider("Systolic mmHg").getAttribute("aria-valuetext")).toBe("120 mmHg");
    expect(slider("Temp °C").getAttribute("aria-valuetext")).toBe("36.8 °C");
    expect(within(channel("RR")).getByRole("button", { name: "Increase RR" })).toBeTruthy();
    expect(
      within(channel("Temp")).getByRole("button", { name: "Enter Temp, 36.8 °C" }),
    ).toBeTruthy();
  });

  it("MX-40 a faders' limits are labelled: the maximum above and the minimum below", () => {
    desk();
    const hr = channel("HR");
    expect(within(hr).getByText("300")).toBeTruthy();
    expect(within(hr).getByText("0")).toBeTruthy();
    expect(within(channel("Temp")).getByText("45.0")).toBeTruthy();
    expect(within(channel("Temp")).getByText("20.0")).toBeTruthy();
  });

  it("MX-42 shows the dash, 'by rhythm' and disables HR in ventricular fibrillation", () => {
    desk({ change: VF });
    const hr = channel("HR");
    expect(within(hr).getByRole("button", { name: /^Enter HR/u }).textContent).toBe("–");
    expect(within(hr).getByText("by rhythm")).toBeTruthy();
    expect(
      within(hr)
        .getByRole("button", { name: /^Enter HR/u })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(slider("HR /min").getAttribute("aria-disabled")).toBe("true");
    expect(within(hr).getByRole("button", { name: "Increase HR" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(within(channel("SpO2")).getByText("not measurable")).toBeTruthy();
    expect(slider("SpO2 %").getAttribute("aria-disabled")).toBe("true");
  });

  it("MX-42 RP-06 warns above and below the range of the rhythm and does not limit the value", () => {
    const { fake } = desk();
    fake.setSnapshot(snapshotWith({ vitals: { hr: 124 }, seq: 2 }));
    expect(screen.getByText("above the rhythm range (max 100)")).toBeTruthy();
    expect(within(channel("HR")).getByRole("button", { name: /^Enter HR/u }).textContent).toBe(
      "124",
    );
    fake.setSnapshot(snapshotWith({ vitals: { hr: 45 }, seq: 3 }));
    expect(screen.getByText("below the rhythm range (min 60)")).toBeTruthy();
    fake.setSnapshot(snapshotWith({ seq: 4 }));
    expect(screen.queryByText(/the rhythm range/u)).toBeNull();
  });

  /** The running trend of the heart rate to 120 that the fake client reports. */
  const HR_TREND: PatientTrends = {
    trends: [{ vital: "hr", to: 120, endsAtMs: SessionTimeMsSchema.parse(60_000) }],
  };

  /** The marker of the target in a channel, if it has one. */
  function targetMarker(name: string): HTMLElement | null {
    return channel(name).querySelector<HTMLElement>("[data-testid='fader-target']");
  }

  it("MX-117 MX-42 says where a running trend ends, in the warn tone, keeps the fader at the value now and marks the target", () => {
    desk({ trends: HR_TREND });
    const note = within(channel("HR")).getByText(/^→ 120 in /u);
    expect(note.getAttribute("data-tone")).toBe("warn");
    const hr = slider("HR /min");
    expect(hr.getAttribute("aria-valuenow")).toBe("80");
    expect(hr.getAttribute("aria-valuetext")).toBe("80 /min, target 120");
    expect(targetMarker("HR")?.getAttribute("aria-hidden")).toBe("true");
    expect(hr.parentElement?.className).toContain("toneTrend");
    expect(within(channel("HR")).getByRole("button", { name: /^Enter HR/u }).textContent).toBe(
      "80",
    );
    expect(targetMarker("SpO2")).toBeNull();
    expect(slider("SpO2 %").getAttribute("aria-valuetext")).toBe("98 %");
  });

  it("MX-117 follows the snapshots: the fader stands at each new value of the patient, glides and keeps the marker", () => {
    const rendered = desk({ trends: HR_TREND });
    for (const [seq, hr] of [
      [2, 81],
      [3, 100],
      [4, 120],
    ] as const) {
      rendered.fake.setSnapshot(snapshotWith({ vitals: { hr }, seq }));
      expect(slider("HR /min").getAttribute("aria-valuenow")).toBe(String(hr));
      expect(slider("HR /min").parentElement?.className).toContain("smooth");
      expect(targetMarker("HR")).not.toBeNull();
    }
  });

  it("MX-118 a key press on a fader is not smooth: the value of the press is shown at once, without a transition", () => {
    const rendered = desk({ trends: HR_TREND });
    const hr = slider("HR /min");
    expect(hr.parentElement?.className).toContain("smooth");
    fireEvent.keyDown(hr, { key: "ArrowUp" });
    expect(hr.getAttribute("aria-valuenow")).toBe("81");
    expect(hr.parentElement?.className).not.toContain("smooth");
    rendered.harness.clock.advanceBy(300);
  });

  it("MX-119 MX-43 CF-11 with a change time a press of + steps from the target of the trend, stands at the sent value and moves the marker at once, then the fader returns to the snapshot", async () => {
    const rendered = desk({ trends: HR_TREND });
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "30000" },
    });
    fireEvent.click(within(channel("HR")).getByRole("button", { name: "Increase HR" }));
    const hr = slider("HR /min");
    expect(hr.getAttribute("aria-valuenow")).toBe("125");
    expect(hr.getAttribute("aria-valuetext")).toBe("125 /min, target 125");
    expect(targetMarker("HR")).not.toBeNull();
    expect(hr.parentElement?.className).not.toContain("smooth");
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { hr: 125 }, transitionMs: 30_000 },
      ]);
    });
    expect(hr.getAttribute("aria-valuenow")).toBe("125");
    // The session has answered the command; the snapshot after the answer confirms the hold (CF-11).
    await Promise.resolve();
    await Promise.resolve();
    rendered.fake.setSnapshot(snapshotWith({ vitals: { hr: 83 }, seq: 2 }));
    expect(hr.getAttribute("aria-valuenow")).toBe("83");
    expect(hr.getAttribute("aria-valuetext")).toBe("83 /min, target 120");
    expect(hr.parentElement?.className).toContain("smooth");
  });

  it("MX-119 with the change time 'Immediate' a press of + shows the new value without a marker", () => {
    desk();
    fireEvent.click(within(channel("HR")).getByRole("button", { name: "Increase HR" }));
    expect(slider("HR /min").getAttribute("aria-valuenow")).toBe("85");
    expect(slider("HR /min").getAttribute("aria-valuetext")).toBe("85 /min");
    expect(targetMarker("HR")).toBeNull();
  });

  it("MX-119 MX-117 a channel that cannot be operated keeps the muted fader without a marker", () => {
    desk({ trends: HR_TREND, change: VF });
    expect(targetMarker("HR")).toBeNull();
    expect(slider("HR /min").getAttribute("aria-disabled")).toBe("true");
    expect(slider("HR /min").parentElement?.className).toContain("toneDisabled");
  });

  it("MX-40 PV-10 shows kPa, °F and the units dialog's choice at once", () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
    };
    const units = createUnitsStore(store);
    desk({ units });
    expect(within(channel("Temp")).getByRole("button", { name: /^Enter Temp/u }).textContent).toBe(
      "36.8",
    );
    renderWithCatalogues(() => (
      <UnitsContext.Provider value={units}>
        <UnitsDialog open onClose={() => undefined} />
      </UnitsContext.Provider>
    ));
    const dialog = screen.getByRole("dialog", { name: "Units" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "°F" }));
    expect(within(channel("Temp")).getByRole("button", { name: /^Enter Temp/u }).textContent).toBe(
      "98.2",
    );
    expect(slider("Temp °F").getAttribute("aria-valuemax")).toBe("113");
    const [, pressure] = within(dialog).getAllByRole("radio", { name: "kPa" });
    if (pressure === undefined) {
      throw new Error("The dialog has no second kPa choice");
    }
    fireEvent.click(pressure);
    expect(within(channel("NIBP")).getByRole("button", { name: /^Enter NIBP/u }).textContent).toBe(
      "16.0/10.7",
    );
    expect(slider("Systolic kPa").getAttribute("aria-valuemax")).toBe("33.3");
  });
});

describe("sending from the desk (MX-43)", () => {
  it("MX-43 coalesces rapid presses of + and − on the injected clock and sends the last value once", async () => {
    const rendered = desk();
    const decrease = within(channel("SpO2")).getByRole("button", { name: "Decrease SpO2" });
    fireEvent.click(decrease);
    fireEvent.click(decrease);
    fireEvent.click(decrease);
    expect(vitalsSent(rendered)).toHaveLength(0);
    expect(within(channel("SpO2")).getByRole("button", { name: /^Enter SpO2/u }).textContent).toBe(
      "95",
    );
    rendered.harness.clock.advanceBy(299);
    expect(vitalsSent(rendered)).toHaveLength(0);
    rendered.harness.clock.advanceBy(1);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 95 }, transitionMs: 0 },
      ]);
    });
  });

  it("MX-43 a key press on a fader is coalesced like − and +: arrows one step, PageUp one − and + step", async () => {
    const rendered = desk();
    const spo2 = slider("SpO2 %");
    fireEvent.keyDown(spo2, { key: "ArrowDown" });
    fireEvent.keyDown(spo2, { key: "ArrowDown" });
    expect(vitalsSent(rendered)).toHaveLength(0);
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 96 }, transitionMs: 0 },
      ]);
    });
    const hr = slider("HR /min");
    fireEvent.keyDown(hr, { key: "PageUp" });
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      // The value of the earlier press is still held until a newer snapshot confirms it (CF-11).
      expect(vitalsSent(rendered).at(-1)).toEqual({
        type: "setVitals",
        vitals: { hr: 85, spo2: 96 },
        transitionMs: 0,
      });
    });
  });

  /** Gives the track of a slider a box, since jsdom has no layout: 100 px high from y 100 to y 200. */
  function layOut(name: string): void {
    const track = slider(name).firstElementChild;
    if (track === null) {
      throw new Error("The slider has no track");
    }
    vi.spyOn(track, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 100,
      left: 0,
      top: 100,
      right: 40,
      bottom: 200,
      width: 40,
      height: 100,
      toJSON: () => ({}),
    });
  }

  it("MX-43 with the change time immediate a drag goes through the 300 ms coalescing, the last value wins", async () => {
    const rendered = desk();
    layOut("SpO2 %");
    const spo2 = slider("SpO2 %");
    fireEvent.pointerDown(spo2, { clientX: 20, clientY: 190, pointerId: 1, button: 0 });
    fireEvent.pointerMove(spo2, { clientX: 20, clientY: 150, pointerId: 1 });
    fireEvent.pointerMove(spo2, { clientX: 20, clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(spo2, { clientX: 20, clientY: 130, pointerId: 1 });
    expect(vitalsSent(rendered)).toHaveLength(0);
    expect(spo2.getAttribute("aria-valuenow")).toBe("70");
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 70 }, transitionMs: 0 },
      ]);
    });
  });

  it("MX-43 with another change time a drag sends nothing until the release and then one command with the change time", async () => {
    const rendered = desk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "30000" },
    });
    layOut("SpO2 %");
    const spo2 = slider("SpO2 %");
    fireEvent.pointerDown(spo2, { clientX: 20, clientY: 190, pointerId: 1, button: 0 });
    fireEvent.pointerMove(spo2, { clientX: 20, clientY: 150, pointerId: 1 });
    fireEvent.pointerMove(spo2, { clientX: 20, clientY: 130, pointerId: 1 });
    expect(spo2.getAttribute("aria-valuenow")).toBe("70");
    rendered.harness.clock.advanceBy(1_000);
    expect(vitalsSent(rendered)).toHaveLength(0);
    expect(within(channel("SpO2")).getByRole("button", { name: /^Enter SpO2/u }).textContent).toBe(
      "70",
    );
    fireEvent.pointerUp(spo2, { clientX: 20, clientY: 130, pointerId: 1 });
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 70 }, transitionMs: 30_000 },
      ]);
    });
  });

  it("MX-43 with another change time a key press on a fader is coalesced and sent with the change time", async () => {
    const rendered = desk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "120000" },
    });
    const spo2 = slider("SpO2 %");
    fireEvent.keyDown(spo2, { key: "ArrowDown" });
    fireEvent.keyDown(spo2, { key: "ArrowDown" });
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 96 }, transitionMs: 120_000 },
      ]);
    });
  });

  it("MX-43 a press with the secondary button on a fader does not make a later key press count as a release", async () => {
    const rendered = desk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "30000" },
    });
    const spo2 = slider("SpO2 %");
    fireEvent.pointerDown(spo2, { clientX: 20, clientY: 150, pointerId: 1, button: 2 });
    fireEvent.keyDown(spo2, { key: "ArrowDown" });
    expect(vitalsSent(rendered)).toHaveLength(0);
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 97 }, transitionMs: 30_000 },
      ]);
    });
  });

  it("MX-43 MX-41 a systolic drag never goes below the diastolic value", async () => {
    const rendered = desk();
    layOut("Systolic mmHg");
    const systolic = slider("Systolic mmHg");
    fireEvent.pointerDown(systolic, { clientX: 20, clientY: 190, pointerId: 1, button: 0 });
    fireEvent.pointerMove(systolic, { clientX: 20, clientY: 195, pointerId: 1 });
    fireEvent.pointerUp(systolic, { clientX: 20, clientY: 195, pointerId: 1 });
    expect(systolic.getAttribute("aria-valuenow")).toBe("80");
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { systolic: 80 }, transitionMs: 0 },
      ]);
    });
  });

  it("MX-43 moves both pressures with the − and + of NIBP", async () => {
    const rendered = desk();
    fireEvent.click(within(channel("NIBP")).getByRole("button", { name: "Increase NIBP" }));
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { systolic: 125, diastolic: 85 }, transitionMs: 0 },
      ]);
    });
  });

  it("MX-43 announces a refusal in the live region and returns the value to the snapshot", async () => {
    const rendered = desk();
    rendered.fake.outcome = { ok: false, error: "unavailable" };
    fireEvent.click(within(channel("SpO2")).getByRole("button", { name: "Decrease SpO2" }));
    expect(within(channel("SpO2")).getByRole("button", { name: /^Enter SpO2/u }).textContent).toBe(
      "97",
    );
    rendered.harness.clock.advanceBy(300);
    expect(await screen.findByText("The training refused the change.")).toBeTruthy();
    await vi.waitFor(() => {
      expect(
        within(channel("SpO2")).getByRole("button", { name: /^Enter SpO2/u }).textContent,
      ).toBe("98");
    });
  });

  it("MX-43 CF-11 keeps accepting presses while a command is in flight", () => {
    const rendered = desk();
    const decrease = within(channel("SpO2")).getByRole("button", { name: "Decrease SpO2" });
    fireEvent.click(decrease);
    rendered.harness.clock.advanceBy(300);
    fireEvent.click(decrease);
    expect(within(channel("SpO2")).getByRole("button", { name: /^Enter SpO2/u }).textContent).toBe(
      "96",
    );
  });
});

describe("exact entry (MX-44)", () => {
  it("MX-44 opens the entry in an adaptive dialog, rejects a value outside the range and sends the applied one at once", async () => {
    const rendered = desk();
    fireEvent.click(within(channel("SpO2")).getByRole("button", { name: /^Enter SpO2/u }));
    const dialog = screen.getByRole("dialog", { name: "SpO2" });
    expect(dialog.getAttribute("data-presentation")).toBeNull();
    const field = within(dialog).getByLabelText("SpO2");
    fireEvent.input(field, { target: { value: "120" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(within(dialog).getByRole("alert").textContent).toBe("Range 0–100");
    expect(vitalsSent(rendered)).toHaveLength(0);
    fireEvent.input(field, { target: { value: "91" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { spo2: 91 }, transitionMs: 0 },
      ]);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("MX-44 sends the entry with the change time", async () => {
    const rendered = desk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "60000" },
    });
    fireEvent.click(within(channel("HR")).getByRole("button", { name: /^Enter HR/u }));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText("HR"), { target: { value: "110" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { hr: 110 }, transitionMs: 60_000 },
      ]);
    });
  });

  it("MX-44 opens NIBP with two fields and names the order of the pressures in the error", async () => {
    const rendered = desk();
    fireEvent.click(within(channel("NIBP")).getByRole("button", { name: /^Enter NIBP/u }));
    const dialog = screen.getByRole("dialog", { name: "NIBP" });
    expect(within(dialog).getByLabelText("Systolic")).toBeTruthy();
    expect(within(dialog).getByLabelText("Diastolic")).toBeTruthy();
    fireEvent.input(within(dialog).getByLabelText("Systolic"), { target: { value: "60" } });
    fireEvent.input(within(dialog).getByLabelText("Diastolic"), { target: { value: "90" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(within(dialog).getByRole("alert").textContent).toBe(
      "Range 0–250 / 150 · the diastolic must not exceed the systolic",
    );
    // The error replaces the hint instead of repeating the range under it.
    expect(within(dialog).queryByText("Range 0–250 / 150")).toBeNull();
    fireEvent.input(within(dialog).getByLabelText("Systolic"), { target: { value: "130" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { systolic: 130, diastolic: 90 }, transitionMs: 0 },
      ]);
    });
  });

  it("MX-44 MX-42 opens no entry where the channel is disabled", () => {
    desk({ change: VF });
    expect(
      within(channel("HR"))
        .getByRole("button", { name: /^Enter HR/u })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      within(channel("SpO2"))
        .getByRole("button", { name: /^Enter SpO2/u })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("Advanced of the desk (MX-45)", () => {
  it("MX-45 starts closed, opens a panel under the header with Shock and Artefacts and closes again", () => {
    desk();
    const toggle = within(region()).getByRole("button", { name: "Advanced" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(within(region()).queryByRole("heading", { name: "Shock" })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(region()).getByRole("heading", { level: 3, name: "Shock" })).toBeTruthy();
    expect(within(region()).getByRole("heading", { level: 3, name: "Artefacts" })).toBeTruthy();
    expect(within(region()).queryByRole("heading", { name: "Measurement" })).toBeNull();
    fireEvent.click(toggle);
    expect(within(region()).queryByRole("heading", { name: "Shock" })).toBeNull();
  });

  it("MX-45 deepens and eases the shock with the selected change time and shows the steps of the presets", async () => {
    const { fake } = desk();
    fireEvent.change(within(region()).getByRole("combobox", { name: "Change over" }), {
      target: { value: "60000" },
    });
    openAdvanced();
    const deepen = within(region()).getByRole("button", { name: "▼ Deepen shock" });
    expect(deepen.textContent).toContain("HR +5 · RR +2 · NIBP −5");
    expect(within(region()).getByRole("button", { name: "▲ Ease shock" }).textContent).toContain(
      "HR −5 · RR −2 · NIBP +5",
    );
    fireEvent.click(deepen);
    await vi.waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "applyPreset",
        presetId: "worsening",
        transitionMs: 60_000,
      });
    });
    fireEvent.click(within(region()).getByRole("button", { name: "▲ Ease shock" }));
    await vi.waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "applyPreset",
        presetId: "improving",
        transitionMs: 60_000,
      });
    });
  });

  it("MX-45 DV-06 sets the artefacts with checkboxes, shows the wanted value at once and sends setFlags", async () => {
    const { fake } = desk();
    openAdvanced();
    const motion = within(region()).getByRole("checkbox", { name: "Patient motion" });
    const noise = within(region()).getByRole("checkbox", { name: "Electrical noise" });
    expect([motion, noise].map((box) => box instanceof HTMLInputElement && box.checked)).toEqual([
      false,
      false,
    ]);
    fireEvent.click(motion);
    expect(motion instanceof HTMLInputElement && motion.checked).toBe(true);
    await vi.waitFor(() => {
      expect(fake.commands).toContainEqual({ type: "setFlags", flags: { motion: true } });
    });
    fireEvent.click(noise);
    await vi.waitFor(() => {
      expect(fake.commands).toContainEqual({ type: "setFlags", flags: { ecgNoise: true } });
    });
  });

  it("MX-45 shows an artefact the snapshot carries and unchecks a refused one", async () => {
    const { fake } = desk({ change: { flags: { motion: true } } });
    openAdvanced();
    const motion = within(region()).getByRole("checkbox", { name: "Patient motion" });
    expect(motion instanceof HTMLInputElement && motion.checked).toBe(true);
    const noise = within(region()).getByRole("checkbox", { name: "Electrical noise" });
    fake.outcome = { ok: false, error: "unavailable" };
    fireEvent.click(noise);
    expect(await screen.findByText("The training refused the change.")).toBeTruthy();
    await vi.waitFor(() => {
      expect(noise instanceof HTMLInputElement && noise.checked).toBe(false);
    });
  });

  it("MX-45 VO-03 offers 'Force value' in place of − and + on SpO2 and NIBP and sends setFlags", async () => {
    const { fake } = desk({ change: noPulse(false) });
    for (const name of ["SpO2", "NIBP"]) {
      const card = channel(name);
      expect(within(card).getByRole("button", { name: "Force value" })).toBeTruthy();
      expect(within(card).queryByRole("button", { name: /^(Decrease|Increase)/u })).toBeNull();
      expect(within(card).getByText("not measurable")).toBeTruthy();
    }
    expect(
      within(channel("HR")).getAllByRole("button", { name: /^(Decrease|Increase)/u }),
    ).toHaveLength(2);
    fireEvent.click(within(channel("SpO2")).getByRole("button", { name: "Force value" }));
    await vi.waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "setFlags",
        flags: { forceMeasurable: true },
      });
    });
  });

  it("MX-45 VO-03 says 'forced' on SpO2 and NIBP and offers 'Back to automatic' under Measurement", async () => {
    const { fake } = desk({ change: noPulse(true) });
    for (const name of ["SpO2", "NIBP"]) {
      expect(within(channel(name)).getByText("forced")).toBeTruthy();
      expect(within(channel(name)).queryByRole("button", { name: "Force value" })).toBeNull();
      expect(
        within(channel(name)).getAllByRole("button", { name: /^(Decrease|Increase)/u }).length,
      ).toBeGreaterThan(0);
    }
    openAdvanced();
    const measurement = within(region()).getByRole("region", { name: "Measurement" });
    expect(within(measurement).getByText("forced")).toBeTruthy();
    expect(
      within(measurement).getByText("SpO2 and NIBP are measured without a palpable pulse"),
    ).toBeTruthy();
    fireEvent.click(within(measurement).getByRole("button", { name: "Back to automatic" }));
    await vi.waitFor(() => {
      expect(fake.commands).toContainEqual({
        type: "setFlags",
        flags: { forceMeasurable: false },
      });
    });
  });

  it("MX-45 VO-03 offers no force button and no Measurement row for a rhythm without a pulse", () => {
    desk({ change: { ...VF, flags: { forceMeasurable: true, pulsePresent: false } } });
    expect(screen.queryByRole("button", { name: /Force value|Back to automatic/u })).toBeNull();
    openAdvanced();
    expect(within(region()).queryByRole("heading", { name: "Measurement" })).toBeNull();
    expect(within(channel("SpO2")).getByText("not measurable")).toBeTruthy();
  });
});

describe("what the desk does not have (MX-45, MX-48)", () => {
  it("MX-45 VO-03 shows 'Force value' and 'Back to automatic' busy while a command is in flight", async () => {
    const rendered = desk({ change: noPulse(false) });
    const force = within(channel("SpO2")).getByRole("button", { name: "Force value" });
    expect(force.getAttribute("aria-busy")).toBeNull();
    // A command that is never answered keeps the panel busy.
    rendered.fake.client.send = (command): Promise<never> => {
      rendered.fake.commands.push(command);
      return new Promise<never>(() => undefined);
    };
    fireEvent.click(force);
    await vi.waitFor(() => {
      expect(force.getAttribute("aria-busy")).toBe("true");
    });
    expect(force.hasAttribute("disabled")).toBe(true);
  });

  it("MX-45 VO-03 sets aria-busy on 'Back to automatic' while a command is in flight", async () => {
    const rendered = desk({ change: noPulse(true) });
    openAdvanced();
    const back = within(region()).getByRole("button", { name: "Back to automatic" });
    expect(back.getAttribute("aria-busy")).toBeNull();
    rendered.fake.client.send = (command): Promise<never> => {
      rendered.fake.commands.push(command);
      return new Promise<never>(() => undefined);
    };
    fireEvent.click(back);
    await vi.waitFor(() => {
      expect(back.getAttribute("aria-busy")).toBe("true");
    });
    expect(back.hasAttribute("disabled")).toBe(true);
  });

  it("MX-45 keeps the shock buttons working when the catalogue gives no steps", async () => {
    const rendered = renderOnClient(
      (fake, enabled) => (
        <PatientTab client={fake.client} rhythms={RHYTHMS} presets={[]} enabled={enabled()} />
      ),
      { snapshot: snapshotWith(), width: TABLET },
    );
    openAdvanced();
    const deepen = within(region()).getByRole("button", { name: "▼ Deepen shock" });
    expect(deepen.getAttribute("aria-describedby")).toBeNull();
    fireEvent.click(deepen);
    await vi.waitFor(() => {
      expect(rendered.fake.commands).toContainEqual({
        type: "applyPreset",
        presetId: "worsening",
        transitionMs: 0,
      });
    });
  });

  it("MX-48 shows neither the preset grid, nor Presets…, nor a pressed preset", () => {
    desk();
    openAdvanced();
    expect(screen.queryByText("State preset")).toBeNull();
    expect(screen.queryByRole("button", { name: "Presets…" })).toBeNull();
    for (const label of [
      "Normal",
      "Pulseless electrical activity",
      "Return of spontaneous circulation",
    ]) {
      expect(screen.queryByRole("button", { name: label })).toBeNull();
    }
  });
});

describe("states of the desk (MX-49, MX-50)", () => {
  it("MX-49 not joined: every control of the desk is disabled and Advanced still opens", () => {
    const { setEnabled } = desk({ change: noPulse(false) });
    setEnabled(false);
    expect(
      within(region()).getByRole<HTMLSelectElement>("combobox", { name: "Change over" }).disabled,
    ).toBe(true);
    for (const item of within(region()).getAllByRole("slider")) {
      expect(item.getAttribute("aria-disabled")).toBe("true");
    }
    for (const button of within(region()).getAllByRole("button", {
      name: /^(Enter|Decrease|Increase|Force value)/u,
    })) {
      expect(button.hasAttribute("disabled")).toBe(true);
    }
    openAdvanced();
    for (const control of [
      ...within(region()).getAllByRole("checkbox"),
      within(region()).getByRole("button", { name: "▼ Deepen shock" }),
      within(region()).getByRole("button", { name: "▲ Ease shock" }),
    ]) {
      expect(control.hasAttribute("disabled")).toBe(true);
    }
  });

  it("MX-49 sends nothing from a fader or a key while the panel is not joined", () => {
    const rendered = desk();
    rendered.setEnabled(false);
    fireEvent.keyDown(slider("SpO2 %"), { key: "ArrowDown" });
    rendered.harness.clock.advanceBy(1_000);
    expect(vitalsSent(rendered)).toHaveLength(0);
  });

  it("MX-50 draws the same six channels for a session whose only monitor has no therapy", () => {
    desk({ devices: [{ ...snapshotDevice("monitor-b8") }] });
    const names = within(region())
      .getAllByRole("group")
      .filter((group) => group.hasAttribute("data-key"))
      .map((group) => group.getAttribute("aria-label"));
    expect(names).toEqual(["HR", "SpO2", "NIBP", "EtCO2", "RR", "Temp"]);
    expect(within(region()).getAllByRole("slider")).toHaveLength(7);
  });
});

/** A connected device of a model for `session:state`. */
function snapshotDevice(model: string): Readonly<Record<string, unknown>> {
  return {
    deviceInstanceId: "123e4567-e89b-42d3-a456-426614174001",
    deviceId: model,
    connected: true,
    label: null,
    setupProfileId: null,
  };
}

describe("layout of the desk (MX-46, MX-51)", () => {
  it("MX-46 from 700 px the channels are cards with vertical faders and one − and + pair, NIBP with two faders", () => {
    desk();
    for (const item of within(region()).getAllByRole("slider")) {
      expect(item.getAttribute("aria-orientation")).toBe("vertical");
    }
    expect(within(region()).getAllByRole("button", { name: /^(Decrease|Increase)/u })).toHaveLength(
      12,
    );
  });

  it("MX-46 below 700 px each channel is a row with a horizontal slider, NIBP with a line S and a line D that each have − and +", () => {
    desk({ width: PHONE });
    for (const item of within(region()).getAllByRole("slider")) {
      expect(item.getAttribute("aria-orientation")).toBe("horizontal");
    }
    expect(within(region()).getAllByRole("button", { name: /^(Decrease|Increase)/u })).toHaveLength(
      14,
    );
    const bp = channel("NIBP");
    expect(within(bp).getByRole("button", { name: "Decrease Systolic" })).toBeTruthy();
    expect(within(bp).getByRole("button", { name: "Increase Diastolic" })).toBeTruthy();
  });

  it("MX-46 on the phone − and + of a pressure line move only that pressure", async () => {
    const rendered = desk({ width: PHONE });
    fireEvent.click(within(channel("NIBP")).getByRole("button", { name: "Increase Diastolic" }));
    rendered.harness.clock.advanceBy(300);
    await vi.waitFor(() => {
      expect(vitalsSent(rendered)).toEqual([
        { type: "setVitals", vitals: { diastolic: 85 }, transitionMs: 0 },
      ]);
    });
  });

  it("MX-46 on the phone 'Force value' stands under the lines and the lines have no − and +", () => {
    desk({ width: PHONE, change: noPulse(false) });
    const spo2 = channel("SpO2");
    expect(within(spo2).getByRole("button", { name: "Force value" })).toBeTruthy();
    expect(within(spo2).queryByRole("button", { name: /^(Decrease|Increase)/u })).toBeNull();
    expect(within(spo2).getByRole("slider").getAttribute("aria-disabled")).toBe("true");
  });

  it("MX-46 MX-51 puts the channels in a row of six columns from 700 px, NIBP twice as wide as one of the others", () => {
    const channels = declarationsOf(DESK_CSS, ".channels");
    expect(channels.get("display")).toBe("flex");
    const wide = [...DESK_CSS.matchAll(/@container \(min-width: 700px\) \{[^}]*\{([^}]*)\}/gu)];
    expect(wide.map((match) => match[1]).join("")).toContain(
      "grid-template-columns: 1fr 1fr 2fr 1fr 1fr 1fr",
    );
  });

  it("MX-46 MX-93 MX-104 from 700 px gives the channel area the height that is left, never below its own content (the 80 px fader track), and the faders row at least 9 rem", () => {
    expect(DESK_CSS).toMatch(
      /@container \(min-width: 700px\) \{\s*\.desk \{[^}]*grid-template-rows: max-content max-content max-content minmax\(min-content, 1fr\)/u,
    );
    expect(DESK_CSS).toMatch(/@container \(min-width: 700px\) \{\s*\.desk \{[^}]*height: 100%/u);
    // The channels row follows the content as well, so the floor is the sum of the card, not a fixed 25.5 rem.
    expect(DESK_CSS).toMatch(
      /grid-template-rows: minmax\(min-content, 1fr\);\s*gap: var\(--app-space-1\)/u,
    );
    expect(CHANNEL_CSS).toMatch(
      /@container \(min-width: 700px\) \{\s*\.channel \{[^}]*--desk-fader-min: 9rem/u,
    );
    expect(declarationsOf(CHANNEL_CSS, ".channel").get("--desk-fader-min")).toBe("16rem");
    expect(declarationsOf(CHANNEL_CSS, ".channel").get("grid-template-rows")).toBe(
      "auto auto auto auto minmax(var(--desk-fader-min), 1fr) auto",
    );
  });

  it("MX-56 MX-105 draws 'Discard changes' in the text colour with an underline, which has a contrast of 4.5 on the warn tint in both themes", () => {
    const discard = declarationsOf(BAR_CSS, ".discard > button");
    expect(discard.get("color")).toBe("var(--color-text)");
    expect(discard.get("text-decoration")).toBe("underline");
    expect(declarationsOf(BAR_CSS, ".bar").get("background-color")).toBe("var(--color-warn-tint)");
    // The wrapper takes no room, so the bar keeps its three boxes in one row.
    expect(declarationsOf(BAR_CSS, ".discard").get("display")).toBe("contents");
  });

  it("MX-51 draws the channel as a hairline card on the paper colour and the value button at least 44 px", () => {
    const card = declarationsOf(CHANNEL_CSS, ".channel");
    expect(card.get("background-color")).toBe("var(--color-paper)");
    expect(card.get("border")).toBe("var(--border-width) solid var(--color-hairline)");
    const value = declarationsOf(CHANNEL_CSS, ".value");
    expect(value.get("min-height")).toBe("var(--target-min)");
    expect(value.get("min-width")).toBe("var(--target-min)");
    expect(value.get("text-decoration")).toBe("underline dotted");
  });

  it("MX-51 draws − and + as ink outlined buttons, which are 44 px at least", () => {
    desk();
    const minus = within(channel("HR")).getByRole("button", { name: "Decrease HR" });
    expect(minus.className).toContain("outline");
    expect(minus.textContent).toBe("−");
  });
});
