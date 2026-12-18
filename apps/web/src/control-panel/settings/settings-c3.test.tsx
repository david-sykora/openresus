import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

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

async function openC3(
  options: Parameters<typeof renderEditor>[0] = {},
): Promise<ReturnType<typeof renderEditor>> {
  const editor = renderEditor({
    device: testDevice("factory", "monitor-c3"),
    service: createFakeProfileService([], "monitor-c3"),
    ...options,
  });
  await screen.findByRole("navigation", { name: /Setting groups/u });
  await screen.findByTestId("setting-system.language");
  return editor;
}

function row(path: string): HTMLElement {
  return screen.getByTestId(`setting-${path}`);
}

describe("the settings editor of MonitorC3", () => {
  it("CC-10 is generated from the descriptors of MonitorC3 and its groups", async () => {
    await openC3();
    const groups = within(groupNav())
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(groups).toHaveLength(14);
    expect(groups.slice(0, 3)).toEqual(["System1", "Display1", "ECG6"]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("MonitorC3");
  });

  it("CC-10 C3-SET-004 lists the built-in profiles under the shared names and the custom ones of the model", async () => {
    await openC3({
      service: createFakeProfileService(
        [{ id: "custom-a", name: "Ward profile", profile: {} }],
        "monitor-c3",
      ),
    });
    const names = within(profileSelect())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names).toEqual(["Factory", "AED training", "ALS training", "Ward profile (custom)"]);
  });

  it("offers Ukrainian in the language field of MonitorC3", async () => {
    await openC3();
    const text = row("system.language").textContent;
    expect(text).toContain("English");
    expect(text).toContain("Czech");
    expect(text).toContain("Ukrainian");
  });

  it("CC-10 searches the fields of MonitorC3 by their label", async () => {
    await openC3();
    search("battery");
    expect(screen.getByTestId("setting-simulation.battery1")).toBeTruthy();
    expect(screen.queryByTestId("setting-system.language")).toBeNull();
  });

  it("CC-10 shows an Off switch beside the stepper of an alarm limit and writes off to the draft", async () => {
    await openC3();
    selectGroup(/^Alarm limits/u);
    const limit = row("alarms.hrLimitsPerMin.low");
    const off = within(limit).getByRole("button", { name: /: Off$/u });
    expect(off.getAttribute("aria-pressed")).toBe("false");
    expectChangeCount(0);
    fireEvent.click(off);
    expect(off.getAttribute("aria-pressed")).toBe("true");
    expect(within(limit).getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(
      true,
    );
    expectChangeCount(1);
    fireEvent.click(off);
    expect(off.getAttribute("aria-pressed")).toBe("false");
    expectChangeCount(0);
  });

  it("CC-10 steps an alarm limit by 5, so the draft stays a profile the schema accepts", async () => {
    await openC3();
    selectGroup(/^Alarm limits/u);
    const low = row("alarms.hrLimitsPerMin.low");
    const before = within(low).getByRole("button", { name: /^Value / }).textContent;
    fireEvent.click(within(low).getByRole("button", { name: "Increase" }));
    const after = within(low).getByRole("button", { name: /^Value / }).textContent;
    expect(Number(after) - Number(before)).toBe(5);
    expectChangeCount(1);
    expect(row("alarms.hrLimitsPerMin.low").textContent).not.toContain("not valid");
    expect(screen.getByRole("button", { name: /^Save and apply/u }).hasAttribute("disabled")).toBe(
      false,
    );
  });

  it("CC-10 shows an Off switch for a volume that can be switched off, and none for a plain number", async () => {
    await openC3();
    selectGroup(/^Spoken prompts/u);
    expect(within(row("voice.volume")).getByRole("button", { name: /: Off$/u })).toBeTruthy();
    selectGroup(/^NIBP/u);
    expect(
      within(row("nibp.initialPressureAdultMmHg")).queryByRole("button", { name: /: Off$/u }),
    ).toBeNull();
  });

  it("CC-10 steps the initial NIBP pressure by 10", async () => {
    await openC3();
    selectGroup(/^NIBP/u);
    const pressure = row("nibp.initialPressureAdultMmHg");
    fireEvent.click(within(pressure).getByRole("button", { name: "Increase" }));
    expect(within(pressure).getByRole("button", { name: /^Value / }).textContent).toBe("190");
  });

  it("CC-10 offers a battery of MonitorC3 as charged or absent only", async () => {
    await openC3();
    selectGroup(/^Simulation/u);
    const state = within(row("simulation.battery1")).getByRole("combobox", {
      name: "Battery state",
    });
    expect(
      within(state)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Charged", "Absent"]);
  });

  it("CC-10 keeps all four battery kinds for MonitorL15", async () => {
    renderEditor();
    await screen.findByRole("heading", { level: 3, name: /Start mode/u });
    selectGroup(/^Simulation/u);
    const state = within(row("simulation.battery1")).getByRole("combobox", {
      name: "Battery state",
    });
    expect(within(state).getAllByRole("option")).toHaveLength(4);
  });

  it("C3-SET-156 C3-SET-158 shows the destinations of the profile by name, read-only, and the default destination as text", async () => {
    await openC3({ device: testDevice("als-training", "monitor-c3") });
    selectGroup(/^Telemetry/u);
    const destinations = row("telemetry.destinations");
    expect(within(destinations).getByDisplayValue("Cardiac centre")).toBeTruthy();
    expect(within(destinations).getByDisplayValue("Dispatch")).toBeTruthy();
    expect(within(destinations).queryByText("No sites")).toBeNull();
    expect(within(destinations).queryByRole("button", { name: "Add site" })).toBeNull();
    for (const box of within(destinations).getAllByRole("textbox")) {
      expect(box.hasAttribute("disabled")).toBe(true);
    }
    expect(within(destinations).getAllByRole("textbox")).toHaveLength(2);
    const preselected = within(row("telemetry.defaultDestination")).getByRole("textbox");
    expect(preselected instanceof HTMLInputElement ? preselected.value : "").toBe("Cardiac centre");
    expect(preselected.hasAttribute("disabled")).toBe(false);
  });
});
