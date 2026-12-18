import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { builtinSetupProfilesOf } from "@openresus/protocol";

import { findSetupForm } from "../../devices/registry.js";
import {
  createFakeProfileService,
  expectChangeCount,
  groupNav,
  profileSelect,
  renderEditor,
  search,
  selectGroup,
  testDevice,
} from "./settings.test-support.js";

afterEach(() => {
  cleanup();
});

const MODEL = "monitor-b8";

async function openB8(
  options: Parameters<typeof renderEditor>[0] = {},
): Promise<ReturnType<typeof renderEditor>> {
  const editor = renderEditor({
    device: testDevice("factory", MODEL),
    service: createFakeProfileService([], MODEL),
    ...options,
  });
  await screen.findByRole("navigation", { name: /Setting groups/u });
  await screen.findByTestId("setting-general.language");
  return editor;
}

function row(path: string): HTMLElement {
  return screen.getByTestId(`setting-${path}`);
}

function valueOf(path: string): string {
  return within(row(path)).getByRole("button", { name: /^Value / }).textContent;
}

function saveAndApply(): HTMLElement {
  return screen.getByRole("button", { name: /^Save and apply/u });
}

/** Types a value into the stepper of a field and confirms it. */
function type(path: string, text: string): void {
  fireEvent.click(within(row(path)).getByRole("button", { name: /^Value / }));
  const entry = within(row(path)).getByRole("textbox", { name: "Type a value" });
  fireEvent.input(entry, { target: { value: text } });
  fireEvent.keyDown(entry, { key: "Enter" });
}

describe("the settings editor of MonitorB8: the form from its descriptors", () => {
  it("B8-SET-005 shows the groups in descriptor order with their field counts and the model name in the heading", async () => {
    await openB8();
    const descriptors = findSetupForm(MODEL)?.fields ?? [];
    const order = [...new Set(descriptors.map((field) => field.group))];
    const counts = order.map(
      (group) => descriptors.filter((field) => field.group === group).length,
    );
    const shown = within(groupNav())
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(shown).toEqual([
      "General2",
      "ECG8",
      "SpO24",
      "NIBP6",
      "CO22",
      "Temperature2",
      "Alarms54",
      "Sounds3",
      "12-lead ECG1",
      "Simulation2",
    ]);
    expect(counts).toEqual([2, 8, 4, 6, 2, 2, 54, 3, 1, 2]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("MonitorB8");
    expect(saveAndApply().textContent).toContain("MonitorB8");
  });

  it("B8-SET-041 lists the three built-in profiles under the shared names and a custom one of the model", async () => {
    await openB8({
      service: createFakeProfileService(
        [{ id: "custom-a", name: "Night ward", profile: {} }],
        MODEL,
      ),
    });
    const names = within(profileSelect())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names).toEqual(["Factory", "ALS training", "Alarm training", "Night ward (custom)"]);
  });

  it("B8-SET-010 offers English, Czech and Ukrainian in the language field", async () => {
    await openB8();
    const text = row("general.language").textContent;
    expect(text).toContain("English");
    expect(text).toContain("Czech");
    expect(text).toContain("Ukrainian");
  });

  it("searches the fields of MonitorB8 by their label and has no battery field", async () => {
    await openB8();
    search("temperature 1");
    expect(screen.getByTestId("setting-alarms.t1.high")).toBeTruthy();
    expect(screen.getByTestId("setting-alarms.t1.low")).toBeTruthy();
    expect(screen.queryByTestId("setting-general.language")).toBeNull();
    search("battery");
    expect(screen.queryByTestId(/^setting-/u)).toBeNull();
    const fields = findSetupForm(MODEL)?.fields ?? [];
    expect(fields.some((field) => field.control === "battery")).toBe(false);
  });
});

describe("the settings editor of MonitorB8: field controls", () => {
  it("B8-SET-210 shows the temperature limit with one decimal, steps it by 0.1 and stops at 25.0 and 45.0", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    const high = row("alarms.t1.high");
    expect(valueOf("alarms.t1.high")).toBe("39.0");
    fireEvent.click(within(high).getByRole("button", { name: "Increase" }));
    expect(valueOf("alarms.t1.high")).toBe("39.1");
    fireEvent.click(within(high).getByRole("button", { name: "Decrease" }));
    fireEvent.click(within(high).getByRole("button", { name: "Decrease" }));
    expect(valueOf("alarms.t1.high")).toBe("38.9");
    expectChangeCount(1);
    for (let steps = 0; steps < 3; steps += 1) {
      fireEvent.click(within(high).getByRole("button", { name: "Increase" }));
    }
    expect(valueOf("alarms.t1.high")).toBe("39.2");
    expect(row("alarms.t1.high").textContent).not.toContain("not valid");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("B8-SET-210 disables Increase at 45.0 and Decrease at 25.0 with exact steps from the ends of a profile", async () => {
    const base = builtinSetupProfilesOf(MODEL).find((entry) => entry.id === "als-training");
    const profile = structuredClone(base?.profile ?? {});
    expect(Reflect.get(profile, "alarms")).toBeDefined();
    const alarms: unknown = Reflect.get(profile, "alarms");
    Reflect.set(Object(alarms), "t1", { enabled: true, high: 44.9, low: 25.1 });
    await openB8({
      device: testDevice("custom-ends", MODEL),
      service: createFakeProfileService([{ id: "custom-ends", name: "Ends", profile }], MODEL),
    });
    selectGroup(/^Alarms/u);
    const increase = within(row("alarms.t1.high")).getByRole("button", { name: "Increase" });
    expect(valueOf("alarms.t1.high")).toBe("44.9");
    expect(increase.hasAttribute("disabled")).toBe(false);
    fireEvent.click(increase);
    expect(valueOf("alarms.t1.high")).toBe("45.0");
    expect(increase.hasAttribute("disabled")).toBe(true);
    const decrease = within(row("alarms.t1.low")).getByRole("button", { name: "Decrease" });
    expect(valueOf("alarms.t1.low")).toBe("25.1");
    fireEvent.click(decrease);
    expect(valueOf("alarms.t1.low")).toBe("25.0");
    expect(decrease.hasAttribute("disabled")).toBe(true);
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("B8-SET-210 takes a typed decimal on the step of the temperature limit and drops one off the step", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    type("alarms.t1.high", "40.5");
    expect(valueOf("alarms.t1.high")).toBe("40.5");
    type("alarms.t1.high", "41");
    expect(valueOf("alarms.t1.high")).toBe("41.0");
    type("alarms.t1.high", "41.55");
    expect(valueOf("alarms.t1.high")).toBe("41.0");
    type("alarms.t1.high", "45.1");
    expect(valueOf("alarms.t1.high")).toBe("41.0");
    expectChangeCount(1);
  });

  it("B8-SET-210 has the Off switch beside a decimal limit and restores the last number", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    const high = row("alarms.t1.high");
    fireEvent.click(within(high).getByRole("button", { name: "Increase" }));
    const off = within(high).getByRole("button", { name: /: Off$/u });
    fireEvent.click(off);
    expect(off.getAttribute("aria-pressed")).toBe("true");
    expect(within(high).getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.click(off);
    expect(valueOf("alarms.t1.high")).toBe("39.1");
  });

  it("keeps a whole-number limit of MonitorB8 stepping by its whole step and showing no decimal", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    expect(valueOf("alarms.hr.high")).toBe("150");
    fireEvent.click(within(row("alarms.hr.high")).getByRole("button", { name: "Increase" }));
    expect(valueOf("alarms.hr.high")).toBe("155");
    expect(valueOf("alarms.spo2.low")).toBe("90");
    fireEvent.click(within(row("alarms.spo2.low")).getByRole("button", { name: "Increase" }));
    expect(valueOf("alarms.spo2.low")).toBe("91");
  });

  it("B8-SET-200 gives an alarm limit object its on switch and two limits with the Off switch; the limits stay editable with the alarm off", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    const enabled = within(row("alarms.hr.enabled")).getByRole("button");
    expect(enabled.getAttribute("aria-pressed")).toBe("true");
    expect(enabled.textContent).toBe("On");
    fireEvent.click(enabled);
    expect(enabled.getAttribute("aria-pressed")).toBe("false");
    expectChangeCount(1);
    for (const path of ["alarms.hr.high", "alarms.hr.low"]) {
      expect(within(row(path)).getByRole("button", { name: /: Off$/u })).toBeTruthy();
      expect(
        within(row(path)).getByRole("button", { name: "Increase" }).hasAttribute("disabled"),
      ).toBe(false);
    }
    fireEvent.click(within(row("alarms.hr.low")).getByRole("button", { name: "Increase" }));
    expect(valueOf("alarms.hr.low")).toBe("55");
    expectChangeCount(2);
  });

  it("B8-SET-200 marks a low limit at or above its high limit as a field error and disables Save and apply, and a low limit below it clears the error", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    type("alarms.hr.low", "150");
    expect(row("alarms.hr.low").textContent).toContain(
      "The value does not fit the other settings.",
    );
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Fix the marked settings to save.")).toBeTruthy();
    type("alarms.hr.low", "145");
    expect(row("alarms.hr.low").textContent).not.toContain("does not fit");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("B8-SET-200 accepts a low limit above the high limit while one of them is off", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    type("alarms.hr.low", "200");
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(row("alarms.hr.high")).getByRole("button", { name: /: Off$/u }));
    expect(row("alarms.hr.low").textContent).not.toContain("does not fit");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("B8-SET-212 B8-SET-227 B8-SET-229 offers exactly the values of the schema for priorities, the audio-off group and latching, with their labels", async () => {
    await openB8();
    selectGroup(/^Alarms/u);
    const tachy = within(row("alarms.priority.tachy")).getAllByRole("radio");
    expect(tachy.map((button) => button.textContent)).toEqual(["High", "Medium", "Low"]);
    const spo2High = within(row("alarms.priority.spo2High")).getAllByRole("radio");
    expect(spo2High.map((button) => button.textContent)).toEqual(["High", "Medium"]);
    const probe = within(row("alarms.priority.spo2ProbeOff")).getAllByRole("radio");
    expect(probe.map((button) => button.textContent)).toEqual(["Medium", "Low"]);
    const group = within(row("alarms.audioOffGroup")).getByRole("combobox");
    expect(
      within(group)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual([
      "None",
      "Apnea Audio Off",
      "ECG Audio Off",
      "Apnea & ECG Audio Off",
      "All Alarms Audio Off",
    ]);
    const latching = within(row("alarms.latching")).getAllByRole("radio");
    expect(latching.map((button) => button.textContent)).toEqual([
      "High priority only",
      "All alarms",
      "None",
    ]);
  });
});
