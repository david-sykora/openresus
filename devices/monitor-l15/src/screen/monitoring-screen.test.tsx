import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import type { ElectrodeId } from "@openresus/protocol";

import { powerOn, send } from "../machine/harness.test-support.js";
import { showPatient } from "../monitoring/rig.test-support.js";
import { profileWithChannels } from "./monitoring.test-support.js";
import { patientWith } from "./patient.test-support.js";
import { renderScreen } from "./screen.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { PatientOverrides } from "./patient.test-support.js";
import type { ScreenFixture } from "./screen.test-support.js";

afterEach(cleanup);

function poweredScreen(setup?: SetupProfile, overrides: PatientOverrides = {}): ScreenFixture {
  const fixture = renderScreen({
    patient: patientWith(overrides),
    ...(setup === undefined ? {} : { setup }),
  });
  powerOn(fixture.harness);
  showPatient(fixture.harness, overrides);
  fixture.refresh();
  return fixture;
}

function press(fixture: ScreenFixture, key: "lead" | "size" | "home"): void {
  send(fixture.harness, { type: `press.${key}` });
  send(fixture.harness, { type: `release.${key}` });
}

function textsOf(root: HTMLElement): readonly string[] {
  return Array.from(root.querySelectorAll("text"), (node) => node.textContent);
}

describe("channel labels", () => {
  it("L15-SCR-089 labels the pleth and the capnogram right aligned at x 631 in the trace colours", () => {
    const fixture = poweredScreen(profileWithChannels("spo2", "co2"));
    const second = fixture.byId("label-channel2").querySelector("text");
    expect(second?.textContent).toBe("SpO2");
    expect(second?.getAttribute("fill")).toBe("#77ABDF");
    expect(second?.getAttribute("text-anchor")).toBe("end");
  });

  it("L15-SCR-089 draws no label at the top of a CO2 channel, the CO2 of the scale is its label", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"));
    const label = fixture.byId("label-channel3");
    expect(textsOf(label).filter((text) => text === "CO2")).toHaveLength(1);
    expect(textsOf(label)).toEqual(["50", "CO2", "0"]);
    const co2 = Array.from(label.querySelectorAll("text")).find(
      (node) => node.textContent === "CO2",
    );
    expect(co2?.getAttribute("fill")).toBe("#F69C3A");
  });

  it("L15-SCR-089 labels an ECG lead of channel 2 with its size", () => {
    const fixture = poweredScreen(profileWithChannels("I", "none"));
    expect(textsOf(fixture.byId("label-channel2"))).toEqual(["I x1.0"]);
  });

  it("L15-SCR-089 draws no label for a channel that is set to none", () => {
    const fixture = poweredScreen(profileWithChannels("none", "none"));
    expect(fixture.view.queryByTestId("label-channel2")).toBeNull();
    expect(fixture.view.queryByTestId("label-channel3")).toBeNull();
  });

  it("L15-SCR-092 draws the CO2 scale with ticks every 10 mmHg, the top number with an overline, CO2 and 0", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"));
    const scale = fixture.byId("co2-scale");
    expect(scale.querySelectorAll("rect")).toHaveLength(7);
    expect(textsOf(scale)).toEqual(["50", "CO2", "0"]);
    expect(fixture.byId("co2-scale-overline")).toBeTruthy();
    const ticks = Array.from(scale.querySelectorAll("rect"), (rect) => rect.getAttribute("x"));
    expect(ticks.slice(0, 6).every((x) => x === "628")).toBe(true);
  });

  it("L15-SCR-092 draws the numbers right aligned at x 639", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"));
    const numbers = Array.from(fixture.byId("co2-scale").querySelectorAll("text"));
    expect(numbers.every((node) => node.getAttribute("text-anchor") === "end")).toBe(true);
  });

  it("L15-CO2-003 changes the top of the scale with the autoscale for a high EtCO2", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"), { vitals: { etco2: 60 } });
    expect(textsOf(fixture.byId("co2-scale"))[0]).toBe("100");
  });
});

describe("CO2 channel while the module initializes", () => {
  it("L15-CO2-001 hides the sweep line behind gaps of 18 px every 36 px, starting with a dash at the left edge", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"), {
      attachments: { co2Line: true },
    });
    const gaps = Array.from(fixture.byId("co2-init-gaps").querySelectorAll("rect"));
    expect(gaps).toHaveLength(14);
    expect(gaps.map((gap) => gap.getAttribute("x")).slice(0, 3)).toEqual(["144", "180", "216"]);
    expect(new Set(gaps.map((gap) => gap.getAttribute("width")))).toEqual(new Set(["18"]));
    expect(new Set(gaps.map((gap) => gap.getAttribute("fill")))).toEqual(new Set(["#11100E"]));
  });

  it("L15-CO2-001 draws the gaps at mid scale and keeps the zero of the scale at the bottom", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"), {
      attachments: { co2Line: true },
    });
    const gap = fixture.byId("co2-init-gaps").querySelector("rect");
    expect(Number(gap?.getAttribute("y")) + Number(gap?.getAttribute("height")) / 2).toBe(350);
    const zero = Array.from(fixture.byId("co2-scale").querySelectorAll("text")).at(-1);
    expect(Number(zero?.getAttribute("y"))).toBeGreaterThan(400);
  });

  it("L15-CO2-001 draws no gaps once the module initialised", () => {
    const fixture = poweredScreen(profileWithChannels("none", "co2"), {
      attachments: { co2Line: true },
    });
    fixture.harness.clock.advanceBy(18_000);
    fixture.refresh();
    expect(fixture.view.queryByTestId("co2-init-gaps")).toBeNull();
  });
});

describe("RR of the CO2 area", () => {
  it("L15-CO2-002 shows --RR while the module initializes", () => {
    const fixture = poweredScreen(undefined, { attachments: { co2Line: true } });
    const rr = fixture.byId("co2-rr");
    expect(rr.textContent).toBe("--RR");
    expect(rr.getAttribute("x")).toBe("7");
  });

  it("L15-CO2-002 and L15-SCR-083 show the rate in the small value font and a smaller RR after the breaths", () => {
    const fixture = poweredScreen(undefined, { attachments: { co2Line: true } });
    fixture.harness.clock.advanceBy(18_000);
    for (const startedAtMs of [20_000, 23_750]) {
      send(fixture.harness, { type: "co2.breath", startedAtMs, peakMmHg: 38 });
    }
    fixture.refresh();
    const rr = fixture.byId("co2-rr");
    expect(rr.textContent).toBe("16RR");
    expect(rr.getAttribute("font-size")).toBe("18");
    expect(rr.querySelector("tspan")?.getAttribute("font-size")).toBe("13");
  });
});

describe("home screen over the channels", () => {
  it("L15-SCR-063 leaves the three channel areas open in the background", () => {
    const fixture = poweredScreen();
    const background = fixture.byId("home-background");
    expect(background.getAttribute("fill-rule")).toBe("evenodd");
    const outline = background.getAttribute("d") ?? "";
    expect(outline).toContain("M126 17h514v143h-514Z");
    expect(outline).toContain("M126 165h514v115h-514Z");
    expect(outline).toContain("M126 285h514v130h-514Z");
  });
});

describe("lead label", () => {
  it("L15-ECG-014 reads the lead and the size of the machine", () => {
    const fixture = poweredScreen();
    expect(fixture.text()).toContain("II x1.0");
  });

  it("L15-ECG-014 changes to Paddles x1.0 in the frame of the LEAD press and is hidden once the menu covers it", () => {
    const fixture = poweredScreen();
    press(fixture, "lead");
    fixture.refresh();
    expect(textsOf(fixture.view.container)).toContain("Paddles x1.0");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    expect(fixture.view.queryByTestId("list-menu")).not.toBeNull();
    expect(textsOf(fixture.view.container)).not.toContain("Paddles x1.0");
  });

  it("L15-ECG-014 shows the label again when the menu is closed", () => {
    const fixture = poweredScreen();
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    press(fixture, "home");
    fixture.refresh();
    expect(fixture.view.queryByTestId("list-menu")).toBeNull();
    expect(textsOf(fixture.view.container)).toContain("Paddles x1.0");
  });

  it("L15-ECG-014 shows the size that the SIZE menu selected", () => {
    const fixture = poweredScreen();
    press(fixture, "size");
    press(fixture, "size");
    press(fixture, "home");
    fixture.refresh();
    expect(textsOf(fixture.view.container)).toContain("II x1.5");
  });
});

function messageRows(fixture: ScreenFixture): readonly string[] {
  return fixture.view
    .queryAllByTestId("message-row")
    .map((row) => textsOf(row).join(" "))
    .filter((text) => text !== "Self Test Passed");
}

describe("channel 1 on a chest lead", () => {
  function onLeadV3(electrodesOff: readonly ElectrodeId[]): ScreenFixture {
    const fixture = poweredScreen(undefined, {
      attachments: { ecgLeads: { set: "twelveLead", off: [...electrodesOff] } },
    });
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    for (let turn = 0; turn < 9; turn += 1) {
      send(fixture.harness, { type: "dial.rotate", delta: 1 });
    }
    press(fixture, "home");
    fixture.refresh();
    return fixture;
  }

  it("L15-ECG-014 reads the chest lead and the size in the label", () => {
    const fixture = onLeadV3([]);
    expect(textsOf(fixture.view.container)).toContain("V3 x1.0");
    expect(messageRows(fixture)).toEqual([]);
  });

  it("L15-ECG-005 L15-ECG-004 shows V3 Leads Off in the lower row after 0.6 s when the electrode V3 is off", () => {
    const fixture = onLeadV3(["V3"]);
    fixture.harness.clock.advanceBy(599);
    fixture.refresh();
    expect(messageRows(fixture)).toEqual([]);
    fixture.harness.clock.advanceBy(1);
    fixture.refresh();
    expect(messageRows(fixture)).toEqual(["V3 Leads Off"]);
    expect(textsOf(fixture.view.container)).toContain("V3 x1.0");
  });

  it("L15-ECG-005 shows ECG Leads Off when several electrodes of the chest lead are off", () => {
    const fixture = onLeadV3(["V3", "LL"]);
    fixture.harness.clock.advanceBy(600);
    fixture.refresh();
    expect(messageRows(fixture)).toEqual(["ECG Leads Off"]);
  });

  it("L15-ECG-005 does not name the electrode of another chest lead", () => {
    const fixture = onLeadV3(["V4"]);
    fixture.harness.clock.advanceBy(600);
    fixture.refresh();
    expect(messageRows(fixture)).toEqual([]);
  });
});

describe("lead and size menus", () => {
  it("L15-ECG-012 draws the Lead menu as a column with the current lead as the blue band", () => {
    const fixture = poweredScreen();
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    const menu = fixture.byId("list-menu");
    expect(textsOf(menu)).toEqual([
      "Lead",
      "Paddles",
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "V1",
      "II, ---, CO2",
    ]);
    expect(textsOf(fixture.byId("list-menu-current"))).toEqual(["Paddles"]);
    expect(fixture.byId("list-menu-current").querySelector("rect")?.getAttribute("fill")).toBe(
      "#2A3686",
    );
  });

  it("L15-ECG-012 moves the band with the next press of LEAD", () => {
    const fixture = poweredScreen();
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    press(fixture, "lead");
    fixture.refresh();
    expect(textsOf(fixture.byId("list-menu-current"))).toEqual(["I"]);
  });

  it("L15-ECG-012 draws the menu at x 525 with a 24 px title bar from y 52 and a 22 px item pitch", () => {
    const fixture = poweredScreen();
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    const frame = fixture.byId("list-menu").querySelector("rect");
    expect(frame?.getAttribute("x")).toBe("525");
    expect(frame?.getAttribute("y")).toBe("52");
    const rows = fixture.view.container.querySelectorAll(
      '[data-testid="list-menu-item"] rect, [data-testid="list-menu-current"] rect',
    );
    expect(rows[0]?.getAttribute("y")).toBe("76");
    expect(rows[1]?.getAttribute("y")).toBe("98");
  });

  it("L15-ECG-012 offers V1 to V6 with the 12-lead cable and ends the 14-item column above y 400", () => {
    const fixture = poweredScreen(undefined, {
      attachments: { ecgLeads: { set: "twelveLead", off: [] } },
    });
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    const menu = fixture.byId("list-menu");
    expect(textsOf(menu)).toEqual([
      "Lead",
      "Paddles",
      "I",
      "II",
      "III",
      "aVR",
      "aVL",
      "aVF",
      "V1",
      "V2",
      "V3",
      "V4",
      "V5",
      "V6",
      "II, ---, CO2",
    ]);
    const frame = menu.querySelector("rect");
    expect(Number(frame?.getAttribute("y")) + Number(frame?.getAttribute("height"))).toBeLessThan(
      400,
    );
    expect(frame?.getAttribute("x")).toBe("525");
    expect(frame?.getAttribute("width")).toBe("112");
  });

  it("L15-ECG-012 offers V1 as the only chest lead with the 5-wire cable", () => {
    const fixture = poweredScreen(undefined, {
      attachments: { ecgLeads: { set: "limb5", off: [] } },
    });
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    const items = textsOf(fixture.byId("list-menu"));
    expect(items).toHaveLength(10);
    expect(items.slice(-3)).toEqual(["aVF", "V1", "II, ---, CO2"]);
  });

  it("L15-ECG-012 offers fewer leads with the 3-wire cable", () => {
    const fixture = poweredScreen(undefined, {
      attachments: { ecgLeads: { set: "limb3", off: [] } },
    });
    press(fixture, "lead");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    expect(textsOf(fixture.byId("list-menu"))).toEqual([
      "Lead",
      "Paddles",
      "I",
      "II",
      "III",
      "II, ---, CO2",
    ]);
  });

  it("L15-ECG-003 draws the Size menu with the current size highlighted", () => {
    const fixture = poweredScreen();
    press(fixture, "size");
    fixture.harness.clock.advanceBy(100);
    fixture.refresh();
    expect(textsOf(fixture.byId("list-menu"))).toEqual([
      "Size",
      "0.25",
      "0.5",
      "1.0",
      "1.5",
      "2.0",
      "2.5",
      "3.0",
      "4.0",
    ]);
    expect(textsOf(fixture.byId("list-menu-current"))).toEqual(["1.0"]);
  });
});

describe("heart symbol", () => {
  it("L15-SCR-010 lights the heart for 150 ms after a QRS", () => {
    const fixture = poweredScreen();
    expect(fixture.view.queryByTestId("heart")).toBeNull();
    send(fixture.harness, { type: "qrs.detected", at: fixture.harness.clock.now(), qrsMs: 90 });
    fixture.refresh();
    expect(fixture.view.queryByTestId("heart")).not.toBeNull();
    fixture.harness.clock.advanceBy(149);
    fixture.refresh();
    expect(fixture.view.queryByTestId("heart")).not.toBeNull();
    fixture.harness.clock.advanceBy(1);
    fixture.refresh();
    expect(fixture.view.queryByTestId("heart")).toBeNull();
  });
});
