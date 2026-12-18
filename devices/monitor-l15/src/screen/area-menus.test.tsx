import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { powerOn, send, snapshotOf } from "../machine/harness.test-support.js";
import { chooseEntry, openAreaMenu, pressDial, turn } from "../menus/area-menu-rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { planChannels } from "./channels/channel-plan.js";
import { STEADY_MONITORING, profileWithChannels } from "./monitoring.test-support.js";
import { DROP_DOWN, MENU_PANEL, PANEL } from "./panel-layout.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";
import { FULL_COLOUR_PALETTE } from "./theme.js";
import { deriveVitalAreas } from "./vital-areas.js";

import type { OutlineArea } from "../machine/context.js";
import type { SetupProfile } from "../setup-profile.js";
import type { PatientOverrides } from "./patient.test-support.js";
import type { ScreenFixture } from "./screen.test-support.js";
import type { Co2Area, VitalArea } from "./vital-areas.js";

afterEach(cleanup);

/** What a test chooses besides the area: the setup profile, the language and the patient. */
interface MenuScreenOptions {
  readonly setup?: SetupProfile;
  readonly locale?: string;
  readonly patient?: PatientOverrides;
}

/** A powered-on screen with an area menu open on its first row. */
function menuScreen(area: OutlineArea, options: MenuScreenOptions = {}): ScreenFixture {
  const { patient, ...rest } = options;
  const fixture = renderScreen({ patient: patientWith(patient), ...rest });
  powerOn(fixture.harness);
  openAreaMenu(fixture.harness, area);
  fixture.refresh();
  return fixture;
}

/** Applies dial inputs to the machine and draws the result. */
function act(fixture: ScreenFixture, input: () => void): void {
  input();
  fixture.refresh();
}

function texts(fixture: ScreenFixture): readonly string[] {
  return [...fixture.byId("menu-panel").querySelectorAll("text")].map(
    (element) => element.textContent,
  );
}

function filledSteps(fixture: ScreenFixture): number {
  return fixture.byId("value-bar").querySelectorAll('[data-filled="true"]').length;
}

function withCo2Units(co2Units: SetupProfile["monitoring"]["co2Units"]): SetupProfile {
  return { ...factoryProfile, monitoring: { ...factoryProfile.monitoring, co2Units } };
}

describe("the HR area menu on the screen", () => {
  it("L15-ECG-008 L15-SCR-051 shows the panel titled HR with the row QRS Volume and a bar of 11 steps", () => {
    const fixture = menuScreen("hr");
    expect(texts(fixture)).toEqual(["HR", "QRS Volume"]);
    expect(fixture.byId("value-bar").querySelectorAll("rect")).toHaveLength(11);
    expect(fixture.byId("selected-row")).toBeTruthy();
  });

  it("L15-SCR-124 fills the steps up to the volume: the first step stands for 0 and all 11 for 10", () => {
    const fixture = menuScreen("hr");
    expect(filledSteps(fixture)).toBe(1);
    act(fixture, () => {
      pressDial(fixture.harness);
      turn(fixture.harness, 1, 4);
    });
    expect(filledSteps(fixture)).toBe(5);
    act(fixture, () => {
      turn(fixture.harness, 1, 20);
    });
    expect(filledSteps(fixture)).toBe(11);
  });

  it("L15-SCR-122 draws the black marker before the value only while the bar is edited", () => {
    const fixture = menuScreen("hr");
    expect(fixture.view.queryByTestId("edit-marker")).toBeNull();
    act(fixture, () => {
      pressDial(fixture.harness);
    });
    expect(fixture.view.queryByTestId("edit-marker")).not.toBeNull();
    act(fixture, () => {
      pressDial(fixture.harness);
    });
    expect(fixture.view.queryByTestId("edit-marker")).toBeNull();
  });

  it("L15-SCR-124 OQ-357 puts the lower edge of the bar on the lower edge of its row", () => {
    const fixture = menuScreen("hr");
    const bottoms = [...fixture.byId("value-bar").querySelectorAll("rect")].map(
      (rect) => Number(rect.getAttribute("y")) + Number(rect.getAttribute("height")),
    );
    expect(new Set(bottoms)).toEqual(new Set([PANEL.rowTop + PANEL.rowPitch]));
  });

  it("L15-SCR-124 draws the bar inside the panel under the title rules", () => {
    const fixture = menuScreen("hr");
    const rects = [...fixture.byId("value-bar").querySelectorAll("rect")];
    for (const rect of rects) {
      const top = Number(rect.getAttribute("y"));
      const bottom = top + Number(rect.getAttribute("height"));
      expect(top).toBeGreaterThanOrEqual(
        PANEL.titleBar + PANEL.titleRuleDark + PANEL.titleRuleLight,
      );
      expect(bottom).toBeLessThanOrEqual(MENU_PANEL.height);
    }
  });
});

describe("the SpO2 area menu on the screen", () => {
  it("L15-SPO-006 shows SpO2_COHb_MetHb with the four rows and their values", () => {
    const fixture = menuScreen("spo2");
    expect(texts(fixture)).toEqual([
      "SpO2_COHb_MetHb",
      "Parameter",
      "SpO2",
      "SpO2 Volume",
      "Sensitivity",
      "Normal",
      "Averaging Time",
      "8 Seconds",
    ]);
  });

  it("L15-SPO-006 L15-SCR-123 the drop-down of Averaging Time lists the four times with the one in force highlighted", () => {
    const fixture = menuScreen("spo2");
    act(fixture, () => {
      turn(fixture.harness, 1, 3);
      pressDial(fixture.harness);
    });
    const list = fixture.byId("drop-down");
    expect([...list.querySelectorAll("text")].map((entry) => entry.textContent)).toEqual([
      "4 Seconds",
      "8 Seconds",
      "12 Seconds",
      "16 Seconds",
    ]);
    const highlight = fixture.byId("drop-down-highlight");
    expect(Number(highlight.getAttribute("y"))).toBe(
      Number(list.querySelector("rect")?.getAttribute("y")) +
        DROP_DOWN.frame +
        DROP_DOWN.entryPitch,
    );
  });

  it("L15-SPO-006 L15-SCR-123 the drop-down is drawn over the value column at the row", () => {
    const fixture = menuScreen("spo2");
    act(fixture, () => {
      pressDial(fixture.harness);
    });
    const frame = fixture.byId("drop-down").querySelector("rect");
    expect(Number(frame?.getAttribute("x"))).toBe(DROP_DOWN.x);
    expect(Number(frame?.getAttribute("y"))).toBe(PANEL.rowTop);
  });

  it("L15-SPO-006 SP10 shows the box of COHb on the area and closes the menu panel", () => {
    const fixture = menuScreen("spo2");
    act(fixture, () => {
      chooseEntry(fixture.harness, "cohb");
    });
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
    expect(fixture.byId("area-spo2").textContent).toContain("COHb");
  });
});

describe("the NIBP area menu on the screen", () => {
  it("L15-NBP-005 shows NIBP with Start in the left column only, Interval Off and Initial Pressure 160 mmHg", () => {
    const fixture = menuScreen("nibp");
    expect(texts(fixture)).toEqual([
      "NIBP",
      "Start",
      "Interval",
      "Off",
      "Initial Pressure",
      "160 mmHg",
    ]);
    expect(fixture.byId("label-value-list").querySelectorAll('rect[width="1"]').length).toBe(2);
  });

  it("L15-NBP-005 L15-SCR-123 the Interval drop-down shows 7 of the 8 entries and a triangle that more follow", () => {
    const fixture = menuScreen("nibp");
    act(fixture, () => {
      turn(fixture.harness, 1);
      pressDial(fixture.harness);
    });
    const entries = [...fixture.byId("drop-down").querySelectorAll("text")].map(
      (entry) => entry.textContent,
    );
    expect(entries).toEqual(["Off", "60 min", "30 min", "15 min", "10 min", "5 min", "3 min"]);
    expect(fixture.view.queryByTestId("more-below")).not.toBeNull();
    act(fixture, () => {
      turn(fixture.harness, 1, 7);
    });
    const scrolled = [...fixture.byId("drop-down").querySelectorAll("text")].map(
      (entry) => entry.textContent,
    );
    expect(scrolled).toEqual(["60 min", "30 min", "15 min", "10 min", "5 min", "3 min", "2 min"]);
    expect(fixture.view.queryByTestId("more-above")).not.toBeNull();
  });

  it("L15-SCR-123 OQ-353 a drop-down that would end below the panel is moved up to the bottom frame", () => {
    const fixture = menuScreen("nibp");
    act(fixture, () => {
      turn(fixture.harness, 1, 2);
      pressDial(fixture.harness);
    });
    const frame = fixture.byId("drop-down").querySelector("rect");
    const top = Number(frame?.getAttribute("y"));
    const bottom = top + Number(frame?.getAttribute("height"));
    expect(bottom).toBe(MENU_PANEL.height - PANEL.frame);
    expect(top).toBeLessThan(PANEL.rowTop + 2 * PANEL.rowPitch);
  });

  it("L15-NBP-005 shows the interval chosen in the menu in the row and the countdown in the area", () => {
    const fixture = menuScreen("nibp", { patient: { attachments: { nibpCuff: true } } });
    act(fixture, () => {
      turn(fixture.harness, 1);
      chooseEntry(fixture.harness, "10");
    });
    expect(texts(fixture)).toContain("10 min");
    expect(fixture.byId("area-nibp").textContent).toContain("10:00");
  });
});

describe("the CO2 area menu on the screen", () => {
  it("L15-CO2-003 OQ-125 shows CO2 with the row Scale on Autoscale", () => {
    const fixture = menuScreen("co2");
    expect(texts(fixture)).toEqual(["CO2", "Scale", "Autoscale"]);
  });

  it("L15-CO2-003 lists the spans in mmHg as 0-20, 0-50 and 0-100", () => {
    const fixture = menuScreen("co2");
    act(fixture, () => {
      pressDial(fixture.harness);
    });
    const entries = [...fixture.byId("drop-down").querySelectorAll("text")].map(
      (entry) => entry.textContent,
    );
    expect(entries).toEqual(["Autoscale", "0-20", "0-50", "0-100"]);
  });

  it("L15-CO2-003 OQ-354 lists the spans in kPa and in Vol % as the unit of the setup says", () => {
    const expected: readonly (readonly [
      SetupProfile["monitoring"]["co2Units"],
      readonly string[],
    ])[] = [
      ["kPa", ["Autoscale", "0-2.7", "0-6.7", "0-13.3"]],
      ["volPercent", ["Autoscale", "0-2.6", "0-6.6", "0-13.2"]],
    ];
    for (const [unit, texts] of expected) {
      const fixture = menuScreen("co2", { setup: withCo2Units(unit) });
      act(fixture, () => {
        pressDial(fixture.harness);
      });
      const entries = [...fixture.byId("drop-down").querySelectorAll("text")].map(
        (entry) => entry.textContent,
      );
      expect(entries, unit).toEqual(texts);
      cleanup();
    }
  });

  it("L15-CO2-003 shows the span chosen in the row", () => {
    const fixture = menuScreen("co2");
    act(fixture, () => {
      chooseEntry(fixture.harness, "50");
    });
    expect(texts(fixture)).toEqual(["CO2", "Scale", "0-50"]);
  });
});

describe("the channel dialog on the screen", () => {
  it("L15-TRD-006 is titled Channel 2 or Channel 3 with the row Waveform on None", () => {
    const channel2 = menuScreen("channel2");
    expect(texts(channel2)).toEqual(["Channel 2", "Waveform", "None"]);
    cleanup();
    const channel3 = menuScreen("channel3");
    expect(texts(channel3)).toEqual(["Channel 3", "Waveform", "None"]);
  });

  it("L15-TRD-006 SC-080 the drop-down of channel 2 lists None, Cascading ECG, SpO2 and CO2", () => {
    const fixture = menuScreen("channel2");
    act(fixture, () => {
      pressDial(fixture.harness);
    });
    const entries = [...fixture.byId("drop-down").querySelectorAll("text")].map(
      (entry) => entry.textContent,
    );
    expect(entries).toEqual(["None", "Cascading ECG", "SpO2", "CO2"]);
  });

  it("L15-TRD-006 SC-080 the drop-down of channel 3 lists None, ECG, SpO2 and CO2", () => {
    const fixture = menuScreen("channel3");
    act(fixture, () => {
      pressDial(fixture.harness);
    });
    const entries = [...fixture.byId("drop-down").querySelectorAll("text")].map(
      (entry) => entry.textContent,
    );
    expect(entries).toEqual(["None", "ECG", "SpO2", "CO2"]);
  });

  it("L15-TRD-006 a source the drop-down does not list shows its name and the drop-down opens on None", () => {
    const named: readonly [SetupProfile["monitoring"]["channel2"], string][] = [
      ["V1", "V1"],
      ["aVL", "aVL"],
      ["p1", "P1"],
      ["p2", "P2"],
      ["trend", "Trend"],
    ];
    for (const [source, name] of named) {
      const fixture = menuScreen("channel2", {
        setup: {
          ...factoryProfile,
          monitoring: { ...factoryProfile.monitoring, channel2: source },
        },
      });
      expect(texts(fixture), source).toEqual(["Channel 2", "Waveform", name]);
      act(fixture, () => {
        pressDial(fixture.harness);
      });
      expect(fixture.byId("drop-down-highlight").parentElement?.textContent).toContain("None");
      cleanup();
    }
  });

  it("L15-TRD-006 shows the entry chosen: ECG on channel 3 and Cascading ECG on channel 2", () => {
    const three = menuScreen("channel3");
    act(three, () => {
      chooseEntry(three.harness, "ecg");
    });
    expect(texts(three)).toEqual(["Channel 3", "Waveform", "ECG"]);
    cleanup();
    const two = menuScreen("channel2");
    act(two, () => {
      chooseEntry(two.harness, "cascade");
    });
    expect(texts(two)).toEqual(["Channel 2", "Waveform", "Cascading ECG"]);
  });

  it("L15-TRD-006 OQ-355 the dialog hides the outline of channel 2 or 3 under it: the panel is drawn after the outline", () => {
    const fixture = menuScreen("channel2");
    const outline = fixture.byId("outline");
    const panel = fixture.byId("menu-panel");
    expect(outline.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it("L15-TRD-006 the title and the rows follow the language (Czech)", () => {
    const fixture = menuScreen("channel3", { locale: "cs" });
    expect(texts(fixture).slice(0, 2)).toEqual(["Kanál 3", "Křivka"]);
  });
});

describe("what a channel choice changes on the screen", () => {
  function plansAfter(
    area: OutlineArea,
    entry: string,
  ): readonly ReturnType<typeof planChannels>[number][] {
    const fixture = menuScreen(area);
    act(fixture, () => {
      chooseEntry(fixture.harness, entry);
    });
    const { context } = snapshotOf(fixture.harness);
    return planChannels({
      settings: context.settings,
      monitoring: STEADY_MONITORING,
      patient: patientWith(),
      palette: FULL_COLOUR_PALETTE,
    });
  }

  it("L15-ECG-009 Cascading ECG makes channel 2 the continuation of channel 1", () => {
    const plans = plansAfter("channel2", "cascade");
    expect(plans.find((plan) => plan.id === "channel2")).toMatchObject({ kind: "cascade" });
  });

  it("L15-TRD-006 SpO2 on channel 3 draws the pleth, ECG on channel 3 draws lead II", () => {
    expect(plansAfter("channel3", "spo2").find((plan) => plan.id === "channel3")).toMatchObject({
      kind: "pleth",
    });
    cleanup();
    expect(plansAfter("channel3", "ecg").find((plan) => plan.id === "channel3")).toMatchObject({
      kind: "ecg",
      source: "II",
    });
  });

  it("L15-TRD-006 CO2 draws the capnogram in the channel and turns the CO2 area orange", () => {
    const plans = plansAfter("channel3", "co2");
    expect(plans.find((plan) => plan.id === "channel3")).toMatchObject({ kind: "capnogram" });
    const fixture = menuScreen("channel3");
    const before = co2Coloured(snapshotOf(fixture.harness).context.settings);
    expect(before).toBe(false);
    act(fixture, () => {
      chooseEntry(fixture.harness, "co2");
    });
    expect(co2Coloured(snapshotOf(fixture.harness).context.settings)).toBe(true);
  });

  it("L15-TRD-006 None removes the waveform of the channel", () => {
    const fixture = menuScreen("channel2", { setup: profileWithChannels("spo2", "none") });
    act(fixture, () => {
      chooseEntry(fixture.harness, "none");
    });
    expect(snapshotOf(fixture.harness).context.settings.channel2).toBe("none");
  });
});

function co2Coloured(
  settings: ReturnType<typeof snapshotOf>["context"]["settings"],
): boolean | undefined {
  const areas: readonly VitalArea[] = deriveVitalAreas({
    patient: patientWith({ attachments: { co2Line: true } }),
    setup: factoryProfile,
    settings,
    spo2Ready: true,
    monitoring: STEADY_MONITORING,
    nowMs: 0,
    nibp: undefined,
  });
  const area = areas.find((entry): entry is Co2Area => entry.id === "co2");
  return area?.coloured;
}

describe("the menus on the screen go away", () => {
  it("L15-SCR-053 L15-SCR-052 HOME and the timeout remove the panel of an area menu", () => {
    const fixture = menuScreen("spo2");
    act(fixture, () => {
      send(fixture.harness, { type: "press.home" });
    });
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
    openAreaMenu(fixture.harness, "nibp");
    fixture.refresh();
    expect(fixture.view.queryByTestId("menu-panel")).not.toBeNull();
    act(fixture, () => {
      fixture.harness.clock.advanceBy(30_000);
    });
    expect(fixture.view.queryByTestId("menu-panel")).toBeNull();
  });
});
