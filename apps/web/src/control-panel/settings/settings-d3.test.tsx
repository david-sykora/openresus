import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { builtinSetupProfilesOf } from "@openresus/protocol";

import { findSetupForm } from "../../devices/registry.js";
import { textOf } from "./field-view.js";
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

const MODEL = "monitor-d3";

/** The groups of D3-SET-005 in their order. */
const GROUPS = [
  "general",
  "display",
  "ecg",
  "spo2",
  "nibp",
  "co2",
  "alarms",
  "sounds",
  "manual",
  "aed",
  "pacer",
  "cpr",
  "simulation",
] as const;

async function openD3(
  options: Parameters<typeof renderEditor>[0] = {},
): Promise<ReturnType<typeof renderEditor>> {
  const editor = renderEditor({
    device: testDevice("als-training", MODEL),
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

function step(path: string, direction: "Increase" | "Decrease"): void {
  fireEvent.click(within(row(path)).getByRole("button", { name: direction }));
}

function optionTexts(path: string): readonly (string | null)[] {
  return within(within(row(path)).getByRole("combobox"))
    .getAllByRole("option")
    .map((option) => option.textContent);
}

function radioTexts(path: string): readonly (string | null)[] {
  return within(row(path))
    .getAllByRole("radio")
    .map((button) => button.textContent);
}

function expectNoFieldError(path: string): void {
  expect(row(path).textContent).not.toContain("does not fit");
  expect(row(path).textContent).not.toContain("not valid");
}

describe("the settings editor of MonitorD3: the form from its descriptors", () => {
  it("D3-SET-005 shows the thirteen groups in the order of the schema with their field counts and the model name in the heading", async () => {
    await openD3();
    const descriptors = findSetupForm(MODEL)?.fields ?? [];
    expect([...new Set(descriptors.map((field) => field.group))]).toEqual([...GROUPS]);
    const counts = GROUPS.map(
      (group) => descriptors.filter((field) => field.group === group).length,
    );
    expect(counts).toEqual([4, 6, 17, 3, 1, 6, 67, 1, 11, 14, 5, 3, 4]);
    const shown = within(groupNav())
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(shown).toEqual([
      "General4",
      "Display6",
      "ECG17",
      "SpO23",
      "NIBP1",
      "CO26",
      "Alarms67",
      "Sounds1",
      "Manual Defib11",
      "AED14",
      "Pacer5",
      "CPR3",
      "Simulation4",
    ]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("MonitorD3");
    expect(saveAndApply().textContent).toContain("MonitorD3");
    expectChangeCount(0);
  });

  it("D3-SET-004 lists the three built-in profiles under the shared names and a custom one of the model", async () => {
    await openD3({
      service: createFakeProfileService(
        [{ id: "custom-a", name: "Ward profile", profile: {} }],
        MODEL,
      ),
    });
    const names = within(profileSelect())
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(names).toEqual(["Factory", "ALS training", "AED training", "Ward profile (custom)"]);
  });

  it("D3-SET-010 offers English, Czech and Ukrainian in the language field", async () => {
    await openD3();
    const text = row("general.language").textContent;
    expect(text).toContain("English");
    expect(text).toContain("Czech");
    expect(text).toContain("Ukrainian");
  });

  it("searches the fields of MonitorD3 by their label and by the model's own words", async () => {
    await openD3();
    search("pad contact");
    expect(screen.getByTestId("setting-simulation.padImpedanceOhm")).toBeTruthy();
    expect(screen.queryByTestId("setting-general.language")).toBeNull();
    search("fico2");
    expect(
      screen
        .getAllByTestId(/^setting-/u)
        .map((field) => field.getAttribute("data-testid"))
        .sort(),
    ).toEqual([
      "setting-alarms.fico2.adu.high",
      "setting-alarms.fico2.enabled",
      "setting-alarms.fico2.level",
      "setting-alarms.fico2.ped.high",
    ]);
    search("set password");
    expect(screen.getByTestId("setting-manual.therapyPassword")).toBeTruthy();
    search("temperature");
    expect(screen.queryByTestId(/^setting-/u)).toBeNull();
  });

  it("shows every field label of the form in English, Czech and Ukrainian", () => {
    const fields = findSetupForm(MODEL)?.fields ?? [];
    expect(fields.length).toBe(142);
    for (const locale of ["en", "cs", "uk"] as const) {
      const translator = createTranslator({ locale, catalogues });
      for (const field of fields) {
        const label = textOf(translator, field.labelKey);
        expect(label.length, `${locale} ${field.path}`).toBeGreaterThan(0);
        expect(label, `${locale} ${field.path}`).not.toBe(field.labelKey);
      }
    }
  });

  it("names every group of MonitorD3 in Czech in the form", async () => {
    renderEditor({
      device: testDevice("als-training", MODEL),
      service: createFakeProfileService([], MODEL),
      locale: "cs",
    });
    await screen.findByRole("navigation", { name: /Skupiny nastavení/u });
    const names = within(groupNav())
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(names).toEqual([
      "Obecné4",
      "Displej6",
      "EKG17",
      "SpO23",
      "NIBP1",
      "CO26",
      "Alarmy67",
      "Zvuky1",
      "Manuální defibrilace11",
      "AED14",
      "Stimulace5",
      "KPR3",
      "Simulace4",
    ]);
  });
});

describe("the settings editor of MonitorD3: field controls", () => {
  it("D3-SET-200 gives an alarm row its on switch, its levels and the limits of both categories; the limits stay editable with the row off", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    const enabled = within(row("alarms.hr.enabled")).getByRole("button");
    expect(enabled.getAttribute("aria-pressed")).toBe("true");
    expect(enabled.textContent).toBe("On");
    expect(radioTexts("alarms.hr.level")).toEqual(["High", "Med"]);
    expect(valueOf("alarms.hr.adu.high")).toBe("120");
    expect(valueOf("alarms.hr.adu.low")).toBe("50");
    expect(valueOf("alarms.hr.ped.high")).toBe("160");
    expect(valueOf("alarms.hr.ped.low")).toBe("75");
    fireEvent.click(enabled);
    expect(enabled.getAttribute("aria-pressed")).toBe("false");
    expectChangeCount(1);
    for (const path of ["alarms.hr.adu.high", "alarms.hr.adu.low", "alarms.hr.ped.high"]) {
      expect(
        within(row(path)).getByRole("button", { name: "Increase" }).hasAttribute("disabled"),
      ).toBe(false);
    }
    step("alarms.hr.adu.low", "Increase");
    expect(valueOf("alarms.hr.adu.low")).toBe("51");
    expectChangeCount(2);
  });

  it("D3-SET-201 offers the third level Low for the PR row only", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    expect(radioTexts("alarms.pr.level")).toEqual(["High", "Med", "Low"]);
    for (const path of [
      "alarms.hr.level",
      "alarms.spo2.level",
      "alarms.nibpSys.level",
      "alarms.nibpMean.level",
      "alarms.nibpDia.level",
      "alarms.etco2.level",
      "alarms.fico2.level",
      "alarms.awrr.level",
    ]) {
      expect(radioTexts(path), path).toEqual(["High", "Med"]);
    }
  });

  it("D3-SET-200 D3-SET-201 takes the limits of the HR and PR rows from 15 to 300 with the distance 2: the boundaries and one step outside", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    type("alarms.hr.adu.high", "300");
    expect(valueOf("alarms.hr.adu.high")).toBe("300");
    type("alarms.hr.adu.high", "301");
    expect(valueOf("alarms.hr.adu.high")).toBe("300");
    type("alarms.hr.adu.high", "17");
    expect(valueOf("alarms.hr.adu.high")).toBe("17");
    type("alarms.hr.adu.high", "16");
    expect(valueOf("alarms.hr.adu.high")).toBe("17");
    type("alarms.hr.adu.low", "15");
    expect(valueOf("alarms.hr.adu.low")).toBe("15");
    type("alarms.hr.adu.low", "14");
    expect(valueOf("alarms.hr.adu.low")).toBe("15");
    type("alarms.hr.adu.low", "298");
    expect(valueOf("alarms.hr.adu.low")).toBe("298");
    type("alarms.hr.adu.low", "299");
    expect(valueOf("alarms.hr.adu.low")).toBe("298");
    type("alarms.pr.ped.high", "300");
    expect(valueOf("alarms.pr.ped.high")).toBe("300");
    type("alarms.pr.ped.low", "14");
    expect(valueOf("alarms.pr.ped.low")).toBe("75");
  });

  it("D3-SET-202 D3-SET-204 D3-SET-205 D3-SET-206 D3-SET-207 D3-SET-208 D3-SET-209 takes the limits of every other row inside its own range", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    const ranges: readonly (readonly [string, string, string])[] = [
      ["alarms.spo2.adu.high", "100", "51"],
      ["alarms.spo2.adu.low", "99", "50"],
      ["alarms.nibpSys.adu.high", "290", "30"],
      ["alarms.nibpSys.ped.high", "240", "30"],
      ["alarms.nibpSys.ped.low", "235", "25"],
      ["alarms.nibpMean.adu.high", "260", "20"],
      ["alarms.nibpMean.ped.high", "215", "20"],
      ["alarms.nibpMean.adu.low", "255", "15"],
      ["alarms.nibpDia.adu.high", "250", "15"],
      ["alarms.nibpDia.ped.high", "200", "15"],
      ["alarms.nibpDia.adu.low", "245", "10"],
      ["alarms.etco2.adu.high", "99", "3"],
      ["alarms.etco2.adu.low", "97", "1"],
      ["alarms.fico2.adu.high", "99", "1"],
      ["alarms.awrr.adu.high", "100", "8"],
      ["alarms.awrr.adu.low", "98", "6"],
    ];
    for (const [path, highest, lowest] of ranges) {
      type(path, highest);
      expect(valueOf(path), `${path} at ${highest}`).toBe(highest);
      type(path, String(Number(highest) + 1));
      expect(valueOf(path), `${path} above ${highest}`).toBe(highest);
      type(path, lowest);
      expect(valueOf(path), `${path} at ${lowest}`).toBe(lowest);
      type(path, String(Number(lowest) - 1));
      expect(valueOf(path), `${path} below ${lowest}`).toBe(lowest);
    }
  });

  it("D3-SET-208 gives FiCO2 a high limit per category and no low limit", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    expect(valueOf("alarms.fico2.adu.high")).toBe("4");
    expect(valueOf("alarms.fico2.ped.high")).toBe("4");
    expect(screen.queryByTestId("setting-alarms.fico2.adu.low")).toBeNull();
    expect(screen.queryByTestId("setting-alarms.fico2.ped.low")).toBeNull();
    expect(within(row("alarms.fico2.enabled")).getByRole("button").textContent).toBe("On");
    expect(radioTexts("alarms.fico2.level")).toEqual(["High", "Med"]);
  });

  it("D3-SET-200 marks a low limit closer to its high limit than the gap of the row as a field error and disables Save and apply", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    type("alarms.hr.adu.low", "119");
    expect(row("alarms.hr.adu.low").textContent).toContain(
      "The value does not fit the other settings.",
    );
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Fix the marked settings to save.")).toBeTruthy();
    type("alarms.hr.adu.low", "118");
    expectNoFieldError("alarms.hr.adu.low");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("D3-SET-204 keeps the distance of 5 of the NIBP rows and of 1 of the SpO2 row", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    type("alarms.nibpSys.adu.low", "156");
    expect(row("alarms.nibpSys.adu.low").textContent).toContain("does not fit");
    type("alarms.nibpSys.adu.low", "155");
    expectNoFieldError("alarms.nibpSys.adu.low");
    type("alarms.spo2.adu.high", "90");
    expect(row("alarms.spo2.adu.low").textContent).toContain("does not fit");
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    type("alarms.spo2.adu.high", "91");
    expectNoFieldError("alarms.spo2.adu.low");
  });

  it("D3-ALM-030 refuses HR and PR both on with an error on the PR switch, and takes the PR alarm once HR is off", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    const pr = within(row("alarms.pr.enabled")).getByRole("button");
    expect(pr.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(pr);
    expect(pr.getAttribute("aria-pressed")).toBe("true");
    expect(row("alarms.pr.enabled").textContent).toContain(
      "The value does not fit the other settings.",
    );
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(row("alarms.hr.enabled")).getByRole("button"));
    expectNoFieldError("alarms.pr.enabled");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("D3-SET-203 refuses a desaturation limit above the SpO2 low limit, which also keeps it below the high limit, and takes it at the low limit", async () => {
    await openD3();
    selectGroup(/^Alarms/u);
    expect(valueOf("alarms.spo2Desat.adu")).toBe("80");
    type("alarms.spo2Desat.adu", "91");
    expect(row("alarms.spo2.adu.low").textContent).toContain("does not fit");
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    type("alarms.spo2Desat.adu", "90");
    expectNoFieldError("alarms.spo2.adu.low");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
    type("alarms.spo2Desat.ped", "99");
    expect(row("alarms.spo2.ped.low").textContent).toContain("does not fit");
    type("alarms.spo2Desat.ped", "100");
    expect(valueOf("alarms.spo2Desat.ped")).toBe("99");
    type("alarms.spo2Desat.ped", "49");
    expect(valueOf("alarms.spo2Desat.ped")).toBe("99");
    type("alarms.spo2Desat.ped", "50");
    expect(valueOf("alarms.spo2Desat.ped")).toBe("50");
    expectNoFieldError("alarms.spo2.ped.low");
  });

  it("D3-SET-450 D3-SET-451 offers exactly the energies of the adult and the paediatric default", async () => {
    await openD3();
    selectGroup(/^Manual Defib/u);
    expect(optionTexts("manual.defaultEnergyAdu")).toEqual([
      "100 J",
      "150 J",
      "170 J",
      "200 J",
      "300 J",
      "360 J",
    ]);
    expect(optionTexts("manual.defaultEnergyPed")).toEqual([
      "10 J",
      "15 J",
      "20 J",
      "30 J",
      "50 J",
      "70 J",
      "100 J",
    ]);
    expect(radioTexts("manual.maxEnergy")).toEqual(["360 J"]);
  });

  it("D3-SET-401 D3-SET-402 offers the energies of an AED series with the first of the category and the others from 1 J", async () => {
    await openD3();
    selectGroup(/^AED/u);
    expect(optionTexts("aed.energyAdu1")).toEqual([
      "100 J",
      "150 J",
      "170 J",
      "200 J",
      "300 J",
      "360 J",
    ]);
    const later = optionTexts("aed.energyAdu2");
    expect(later.slice(0, 3)).toEqual(["1 J", "2 J", "3 J"]);
    expect(later.at(-1)).toBe("360 J");
    expect(optionTexts("aed.energyPed1")).toEqual([
      "10 J",
      "15 J",
      "20 J",
      "30 J",
      "50 J",
      "70 J",
      "100 J",
    ]);
  });

  it("D3-SET-140 offers exactly the sixteen NIBP intervals, Manual first, as the start Interval of every switch-on", async () => {
    await openD3();
    selectGroup(/^NIBP/u);
    expect(optionTexts("nibp.interval")).toEqual([
      "Manual",
      "1 min",
      "2 min",
      "2.5 min",
      "3 min",
      "5 min",
      "10 min",
      "15 min",
      "20 min",
      "30 min",
      "1 h",
      "1.5 h",
      "2 h",
      "3 h",
      "4 h",
      "8 h",
    ]);
    expect(row("nibp.interval").textContent).toContain("Manual");
  });

  it("D3-SET-500 steps the pacer rate by 5 between 30 and 210 and drops a number off the step", async () => {
    await openD3();
    selectGroup(/^Pacer/u);
    expect(valueOf("pacer.rate")).toBe("70");
    step("pacer.rate", "Increase");
    expect(valueOf("pacer.rate")).toBe("75");
    step("pacer.rate", "Decrease");
    step("pacer.rate", "Decrease");
    expect(valueOf("pacer.rate")).toBe("65");
    type("pacer.rate", "72");
    expect(valueOf("pacer.rate")).toBe("65");
    type("pacer.rate", "210");
    expect(valueOf("pacer.rate")).toBe("210");
    expect(
      within(row("pacer.rate")).getByRole("button", { name: "Increase" }).hasAttribute("disabled"),
    ).toBe(true);
    type("pacer.rate", "30");
    expect(valueOf("pacer.rate")).toBe("30");
    expect(
      within(row("pacer.rate")).getByRole("button", { name: "Decrease" }).hasAttribute("disabled"),
    ).toBe(true);
    type("pacer.rate", "25");
    expect(valueOf("pacer.rate")).toBe("30");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("D3-SET-008 takes a password of exactly four digits as a passcode and refuses every other text", async () => {
    await openD3({ device: testDevice("aed-training", MODEL) });
    selectGroup(/^Manual Defib/u);
    const password = within(row("manual.therapyPassword")).getByLabelText("Set Password");
    expect(password.getAttribute("type")).toBe("password");
    expect(password.hasAttribute("disabled")).toBe(false);
    expect(password instanceof HTMLInputElement ? password.value : "").toBe("0000");
    fireEvent.input(password, { target: { value: "123" } });
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    expect(row("manual.therapyPassword").textContent).toContain("wrong format");
    fireEvent.input(password, { target: { value: "12345" } });
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    fireEvent.input(password, { target: { value: "12a4" } });
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    fireEvent.input(password, { target: { value: "" } });
    expect(saveAndApply().hasAttribute("disabled")).toBe(true);
    fireEvent.input(password, { target: { value: "1234" } });
    expect(row("manual.therapyPassword").textContent).not.toContain("wrong format");
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
    expectChangeCount(1);
  });

  it("D3-SET-008 greys the password out while the therapy access is not password and brings it back with the access", async () => {
    await openD3();
    selectGroup(/^Manual Defib/u);
    expect(
      within(row("manual.therapyPassword")).getByLabelText("Set Password").hasAttribute("disabled"),
    ).toBe(true);
    const access = within(row("manual.therapyAccess")).getAllByRole("radio");
    expect(access.map((button) => button.textContent)).toEqual(["Direct", "Confirmed", "Password"]);
    const [, , passwordAccess] = access;
    fireEvent.click(passwordAccess ?? row("manual.therapyAccess"));
    expect(
      within(row("manual.therapyPassword")).getByLabelText("Set Password").hasAttribute("disabled"),
    ).toBe(false);
  });

  it("D3-SET-040 offers the battery slot as charged with a percent or absent, and edits the charge from 0 to 100", async () => {
    await openD3();
    selectGroup(/^Simulation/u);
    const state = within(row("simulation.battery1")).getByRole("combobox", {
      name: "Battery state",
    });
    expect(
      within(state)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Charged", "Absent"]);
    expect(valueOf("simulation.battery1")).toBe("100");
    step("simulation.battery1", "Decrease");
    expect(valueOf("simulation.battery1")).toBe("99");
    type("simulation.battery1", "0");
    expect(valueOf("simulation.battery1")).toBe("0");
    type("simulation.battery1", "101");
    expect(valueOf("simulation.battery1")).toBe("0");
    fireEvent.change(state, { target: { value: "absent" } });
    expect(
      within(row("simulation.battery1")).queryByRole("button", { name: /^Value / }),
    ).toBeNull();
    expect(saveAndApply().hasAttribute("disabled")).toBe(false);
  });

  it("D3-SET-041 D3-SET-042 D3-SET-460 edits mains, the therapy cable and the contact impedance of the pads", async () => {
    await openD3();
    selectGroup(/^Simulation/u);
    const mains = within(row("simulation.mains")).getByRole("button");
    const cable = within(row("simulation.therapyCable")).getByRole("button");
    expect(mains.getAttribute("aria-pressed")).toBe("true");
    expect(cable.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(mains);
    fireEvent.click(cable);
    expect(mains.getAttribute("aria-pressed")).toBe("false");
    expect(cable.getAttribute("aria-pressed")).toBe("false");
    expect(valueOf("simulation.padImpedanceOhm")).toBe("80");
    type("simulation.padImpedanceOhm", "400");
    expect(valueOf("simulation.padImpedanceOhm")).toBe("400");
    type("simulation.padImpedanceOhm", "401");
    expect(valueOf("simulation.padImpedanceOhm")).toBe("400");
    type("simulation.padImpedanceOhm", "24");
    expect(valueOf("simulation.padImpedanceOhm")).toBe("400");
    type("simulation.padImpedanceOhm", "25");
    expect(valueOf("simulation.padImpedanceOhm")).toBe("25");
    expectChangeCount(3);
  });

  it("keeps the stored value of every field of the built-in profiles a value the form accepts", async () => {
    for (const entry of builtinSetupProfilesOf(MODEL)) {
      await openD3({ device: testDevice(entry.id, MODEL) });
      expectChangeCount(0);
      expect(screen.queryByText("Fix the marked settings to save."), entry.id).toBeNull();
      cleanup();
    }
  });
});
