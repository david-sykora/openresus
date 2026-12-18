import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import type { AnyDeviceDefinition } from "@openresus/device-sdk";

import { findDeviceDefinition } from "../../devices/registry.js";
import { isJsonObject } from "./json-value.js";
import { readPath } from "./profile-path.js";
import {
  createFakeProfileService,
  editorReady,
  expectChangeCount,
  groupNav,
  renderEditor,
  search,
  selectGroup,
  testDevice,
} from "./settings.test-support.js";

afterEach(() => {
  cleanup();
});

function monitorDefinition(): AnyDeviceDefinition {
  const found = findDeviceDefinition("monitor-l15");
  if (found === undefined) {
    throw new Error("The registry has no MonitorL15");
  }
  return found;
}

const monitorL15 = monitorDefinition();

function selectedProfile(): string {
  const select = screen.getByLabelText(/^(Profile|Profil):$/u);
  return select instanceof HTMLSelectElement ? select.value : "";
}

function fieldRow(path: string): HTMLElement {
  return screen.getByTestId(`setting-${path}`);
}

describe("settings editor: entry and profile", () => {
  it("ST-01 opens on the profile of the device instance", async () => {
    renderEditor({
      device: testDevice("als-training"),
      defaults: { "monitor-l15": "aed-passcode" },
    });
    await editorReady();
    expect(selectedProfile()).toBe("als-training");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("Settings of monitor");
  });

  it("ST-01 opens on the session default of the model when the instance has no profile", async () => {
    renderEditor({ defaults: { "monitor-l15": "aed-passcode" } });
    await editorReady();
    expect(selectedProfile()).toBe("aed-passcode");
  });

  it("ST-01 opens on the factory profile when neither the instance nor the session names one", async () => {
    renderEditor();
    await editorReady();
    expect(selectedProfile()).toBe("factory");
  });

  it("ST-01 leaves through the back button when nothing is unsaved", async () => {
    const editor = renderEditor();
    await editorReady();
    fireEvent.click(screen.getByRole("button", { name: /Back to the run/u }));
    expect(editor.onClose).toHaveBeenCalledTimes(1);
  });

  it("ST-05 starts the draft as the selected profile read from the service", async () => {
    const editor = renderEditor({ device: testDevice("aed-training") });
    await editorReady();
    expect(editor.service.calls[0]).toEqual({
      method: "GET",
      profileId: "aed-training",
      body: undefined,
    });
    expect(screen.getByText("No changes")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: /Start mode/u })).toBeTruthy();
  });

  it("ST-05 says when the profile cannot be loaded", async () => {
    const service = createFakeProfileService();
    renderEditor({
      service,
      api: {
        ...service.api,
        get: () => Promise.resolve({ ok: false, failure: { code: "network", message: undefined } }),
      },
    });
    expect(await screen.findByText("The profile could not be loaded.")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 3, name: /Start mode/u })).toBeNull();
  });
});

describe("settings editor: generated form", () => {
  it("offers Ukrainian in the language field of MonitorL15", async () => {
    renderEditor();
    await editorReady();
    const text = fieldRow("general.language").textContent;
    expect(text).toContain("English");
    expect(text).toContain("Czech");
    expect(text).toContain("Ukrainian");
  });

  it("draws a row and a control for every descriptor of MonitorL15", async () => {
    renderEditor();
    await editorReady();
    const seen = new Set<string>();
    for (const button of within(groupNav()).getAllByRole("button")) {
      fireEvent.click(button);
      for (const row of document.querySelectorAll("[data-testid^='setting-']")) {
        seen.add(row.getAttribute("data-testid")?.replace("setting-", "") ?? "");
        expect(
          row.querySelector("button, input, select, [role='group'], ol"),
          row.id,
        ).not.toBeNull();
      }
    }
    expect([...seen].sort()).toEqual(monitorL15.setupFields.map((field) => field.path).sort());
  });

  it("labels the rows from the device catalogue and uses the device group names", async () => {
    renderEditor();
    await editorReady();
    const nav = groupNav();
    const groups = [/^General\d/u, /^Manual\d/u, /^AED\d/u, /^Metronome\d/u, /^Pacing\d/u];
    for (const name of [...groups, /^Monitoring\d/u, /^Simulation\d/u]) {
      expect(within(nav).getByRole("button", { name })).toBeTruthy();
    }
    selectGroup(/^Manual\d/u);
    expect(within(fieldRow("manual.manualAccess")).getAllByText("Manual access")).not.toHaveLength(
      0,
    );
    expect(
      within(fieldRow("manual.manualAccess")).getByRole("combobox").hasAttribute("disabled"),
    ).toBe(false);
  });

  it("lists the groups of the descriptors in order with no Common group and opens on the first", async () => {
    renderEditor();
    await editorReady();
    const names = within(groupNav())
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(names[0]).toBe("General8");
    expect(names[1]).toBe("Manual7");
    expect(names.at(-1)).toBe("Simulation6");
    expect(names.some((name) => name.includes("Common"))).toBe(false);
    expect(
      within(groupNav())
        .getByRole("button", { name: /^General/u })
        .getAttribute("aria-current"),
    ).toBe("true");
    expect(
      within(groupNav())
        .getByRole("button", { name: /^Manual/u })
        .hasAttribute("aria-current"),
    ).toBe(false);
  });

  it("has no filter and lists every field of the selected group", async () => {
    renderEditor();
    await editorReady();
    expect(screen.queryByRole("radio", { name: /^(Common|All|Changes \d+)$/u })).toBeNull();
    selectGroup(/^Manual\d/u);
    expect(screen.getByTestId("setting-manual.manualAccess")).toBeTruthy();
    expect(screen.getByTestId("setting-manual.syncAfterShock")).toBeTruthy();
    expect(document.querySelectorAll("[data-testid^='setting-']")).toHaveLength(7);
  });

  it("finds a setting by a word of its label without regard to case or diacritics", async () => {
    renderEditor({ locale: "cs" });
    await editorReady();
    search("hlasitost");
    expect(within(fieldRow("alarms.alarmVolume")).getAllByText("Hlasitost")).not.toHaveLength(0);
    search("HLASITOST");
    expect(screen.getByTestId("setting-alarms.alarmVolume")).toBeTruthy();
    search("manualni");
    expect(
      within(fieldRow("manual.manualAccess")).getAllByText(/Přístup k manuálnímu režimu/u),
    ).not.toHaveLength(0);
  });

  it("searches every group and groups the results", async () => {
    renderEditor();
    await editorReady();
    selectGroup(/^Pacing\d/u);
    search("channel");
    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toContain("Monitoring");
    expect(screen.getByTestId("setting-monitoring.channel2")).toBeTruthy();
    expect(screen.queryByTestId("setting-pacing.ratePpm")).toBeNull();
    search("no such setting at all");
    expect(screen.getByText("No settings match.")).toBeTruthy();
  });

  it("marks a changed field and counts it in its group and in the footer", async () => {
    renderEditor();
    await editorReady();
    selectGroup(/^Alarms\d/u);
    const toggleVolume = within(fieldRow("alarms.alarmVolume")).getByRole("button", {
      name: "Increase",
    });
    fireEvent.click(toggleVolume);
    expect(within(fieldRow("alarms.alarmVolume")).getByText("• changed")).toBeTruthy();
    expect(within(groupNav()).getByRole("button", { name: /^Alarms\d+1 change$/u })).toBeTruthy();
    expectChangeCount(1);
    expect(screen.getByTestId("setting-alarms.alarmsAtPowerOn")).toBeTruthy();
  });

  it("puts the group list in a select above the fields in the compact layout", async () => {
    renderEditor({ density: "compact" });
    await editorReady();
    expect(screen.queryByRole("navigation", { name: /Setting groups/u })).toBeNull();
    const select = screen.getByLabelText("Group");
    expect(select instanceof HTMLSelectElement ? select.options.length : 0).toBe(14);
    expect(select instanceof HTMLSelectElement ? select.value : "").toBe("general");
    fireEvent.change(select, { target: { value: "alarms" } });
    expect(screen.getByTestId("setting-alarms.alarmVolume")).toBeTruthy();
    expect(screen.queryByTestId("setting-aed.passcode")).toBeNull();
  });

  it("disables a field and says why when enabledWhen rules it out, keeping its value", async () => {
    const guarded: AnyDeviceDefinition = {
      ...monitorL15,
      setupFields: monitorL15.setupFields.map((field) =>
        field.path === "alarms.alarmsAtPowerOn"
          ? {
              ...field,
              enabledWhen: (profile: unknown): boolean =>
                isJsonObject(profile) && readPath(profile, "alarms.alarmVolume") === 5,
            }
          : field,
      ),
    };
    renderEditor({ devices: [guarded] });
    await editorReady();
    selectGroup(/^Alarms\d/u);
    const row = fieldRow("alarms.alarmsAtPowerOn");
    expect(within(row).getByRole("button").hasAttribute("disabled")).toBe(false);
    expect(within(row).queryByText(/Not available with the current value/u)).toBeNull();
    fireEvent.click(
      within(fieldRow("alarms.alarmVolume")).getByRole("button", { name: "Decrease" }),
    );
    const button = within(row).getByRole("button", { name: /Alarms at power on Off/u });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(
      within(row).getByText(/Not available with the current value of another setting/u),
    ).toBeTruthy();
    expect(button.getAttribute("aria-describedby")).toContain("-hint");
  });
});

describe("settings editor: derived values", () => {
  it("shows the start mode with the inputs it is computed from", async () => {
    renderEditor({ device: testDevice("aed-training") });
    await editorReady();
    const card = screen.getByRole("region", { name: /Start mode/u });
    expect(within(card).getByText("AED", { selector: "p" })).toBeTruthy();
    expect(within(card).getByText(/Manual access = AED, confirm once/u)).toBeTruthy();
    expect(within(card).getByText(/Channel 1 default = Paddles/u)).toBeTruthy();
    expect(within(card).getByText(/computed from 2 settings/u)).toBeTruthy();
    expect(within(card).getByText("Shortcut: sets both values at once")).toBeTruthy();
  });

  it("applies a shortcut to the draft and marks the field changed like a manual edit", async () => {
    renderEditor({ device: testDevice("aed-training") });
    await editorReady();
    const card = screen.getByRole("region", { name: /Start mode/u });
    selectGroup(/^Manual\d/u);
    fireEvent.click(within(card).getByRole("radio", { name: "Manual" }));
    expect(within(card).getByText("Manual", { selector: "p" })).toBeTruthy();
    expect(within(card).getByText(/Manual access = Manual, direct/u)).toBeTruthy();
    expectChangeCount(1);
    expect(within(fieldRow("manual.manualAccess")).getByText("• changed")).toBeTruthy();
    expect(screen.getByText(/1 change · applies at the next power-on/u)).toBeTruthy();
  });

  it("changes a second input of the computed value and follows it", async () => {
    renderEditor({ device: testDevice("aed-training") });
    await editorReady();
    const card = screen.getByRole("region", { name: /Start mode/u });
    fireEvent.click(within(card).getByRole("radio", { name: "Advisory" }));
    expect(within(card).getByText("Advisory", { selector: "p" })).toBeTruthy();
    expect(within(card).getByText(/Channel 1 default = II/u)).toBeTruthy();
    expectChangeCount(1);
    fireEvent.click(within(card).getByRole("radio", { name: "AED" }));
    expect(within(card).getByText("AED", { selector: "p" })).toBeTruthy();
    expectChangeCount(0);
  });
});

describe("settings editor: applies-when text", () => {
  it("ST-08 counts the changes and says they apply at the next power-on", async () => {
    renderEditor();
    await editorReady();
    expect(screen.getByText("No changes")).toBeTruthy();
    selectGroup(/^AED\d/u);
    fireEvent.click(within(fieldRow("aed.stackedShocks")).getByRole("button"));
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByText("1 change · applies at the next power-on of the monitor"),
    ).toBeTruthy();
  });

  it("ST-08 names the changed fields that apply at once", async () => {
    renderEditor();
    await editorReady();
    selectGroup(/^Alarms\d/u);
    fireEvent.click(
      within(fieldRow("alarms.alarmVolume")).getByRole("button", { name: "Increase" }),
    );
    selectGroup(/^AED\d/u);
    fireEvent.click(within(fieldRow("aed.stackedShocks")).getByRole("button"));
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByText(
        "2 changes · applies at the next power-on of the monitor (Volume at once)",
      ),
    ).toBeTruthy();
  });

  it("ST-08 leaves the brackets out when no changed field applies at once", async () => {
    renderEditor({ locale: "cs" });
    await editorReady();
    selectGroup(/^AED\d/u);
    fireEvent.click(within(fieldRow("aed.stackedShocks")).getByRole("button"));
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText("1 změna · platí při příštím zapnutí monitoru")).toBeTruthy();
  });
});

describe("settings editor: accessibility", () => {
  it("gives every field a label and, where the device words one, a description", async () => {
    renderEditor();
    await editorReady();
    let described = 0;
    for (const button of within(groupNav()).getAllByRole("button")) {
      fireEvent.click(button);
      for (const row of document.querySelectorAll("[data-testid^='setting-']")) {
        const hint = row.querySelector("p[id$='-hint']");
        const named = row.querySelector("[aria-label], label, button, [role='group']");
        expect(named, row.id).not.toBeNull();
        if (hint !== null) {
          described += 1;
          const target = row.querySelector(`[aria-describedby~='${hint.id}']`);
          expect(target, hint.id).not.toBeNull();
        }
      }
    }
    expect(described).toBeGreaterThan(5);
  });

  it("makes the PIN a numeric password field that the browser does not remember", async () => {
    renderEditor();
    await editorReady();
    selectGroup(/^AED\d/u);
    const input = within(fieldRow("aed.passcode")).getByLabelText("Passcode");
    expect(input.getAttribute("type")).toBe("password");
    expect(input.getAttribute("inputmode")).toBe("numeric");
    expect(input.getAttribute("autocomplete")).toBe("off");
    expect(input.getAttribute("aria-describedby")).toContain("settings-field-aed.passcode-hint");
  });

  it("uses a navigation list with aria-current for the groups", async () => {
    renderEditor();
    await editorReady();
    const nav = groupNav();
    expect(within(nav).getAllByRole("listitem")).toHaveLength(14);
    selectGroup(/^Alarms\d/u);
    const current = within(nav)
      .getAllByRole("button")
      .filter((button) => button.getAttribute("aria-current") === "true");
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toMatch(/^Alarms/u);
  });
});
