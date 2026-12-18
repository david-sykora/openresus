import { fireEvent, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { attachedPatient, monitoredPatient, patientWith } from "./patient.test-support.js";
import {
  LANDSCAPE_HOST,
  PORTRAIT_HOST,
  cleanupScreens,
  renderScreen,
} from "./render.test-support.js";
import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT } from "./screen/layout.js";
import { regionOf } from "./screen/regions.js";

import type { RenderedScreen } from "./render.test-support.js";
import type { Rect, RegionName, StageLayout } from "./screen/layout.js";

afterEach(cleanupScreens);

/** The rectangle of an element in stage px: the inline offsets of the element and its parents added up. */
function stageRectOf(element: HTMLElement): Rect {
  let x = 0;
  let y = 0;
  for (let node: HTMLElement | null = element; node !== null; node = node.parentElement) {
    x += Number.parseFloat(node.style.left === "" ? "0" : node.style.left);
    y += Number.parseFloat(node.style.top === "" ? "0" : node.style.top);
  }
  return {
    x,
    y,
    width: Number.parseFloat(element.style.width),
    height: Number.parseFloat(element.style.height),
  };
}

/** Narrows a name read from the DOM to a region of the layout: it is one exactly when the layout has a rectangle for it. */
function isRegionOf(layout: StageLayout, name: string): name is RegionName {
  return Object.hasOwn(layout.regions, name);
}

/** Every element that stands at a region, by the name of the region. */
function regionElements(screen: RenderedScreen): ReadonlyMap<string, HTMLElement> {
  const map = new Map<string, HTMLElement>();
  for (const element of screen.container.querySelectorAll<HTMLElement>("[data-region]")) {
    map.set(String(element.dataset["region"]), element);
  }
  return map;
}

/**
 * The regions the screen draws without an element of their own: the two columns only hold layout, and
 * the charge bar is a child of `Charge` that the style sheet puts at its bottom edge (G1-SCR-019).
 */
const UNDRAWN: ReadonlySet<string> = new Set(["vitalsColumn", "controlsColumn", "defi.chargeBar"]);

/** The text of the element at a region. */
function textAt(screen: RenderedScreen, region: string): string {
  return regionElements(screen).get(region)?.textContent ?? "(no element)";
}

/** The texts of the idle screen with both parts attached, in Czech, by region (G1-SCR-030 to G1-SCR-035). */
const CZECH_IDLE_TEXTS: Readonly<Record<string, string>> = {
  "ecg.name": "EKG",
  "ecg.leadPads": "Elektr.",
  "ecg.leadII": "II",
  "ecg.label": "TF /min",
  "ecg.number": "80",
  "spo2.name": "SpO₂",
  "spo2.label": "SpO₂ %",
  "spo2.number": "98",
  "spo2.pulse": "Puls 80 /min",
  "co2.name": "CO₂",
  "co2.label": "EtCO₂ mmHg",
  "co2.number": "38",
  "co2.resp": "Dech 16 /min",
  "nibp.name": "Tlak (NIBP)",
  "nibp.button": "Změřit tlak",
  "nibp.status": "Měří se jen na vyžádání",
  "nibp.label": "mmHg",
  "nibp.number": "–/–",
  "nibp.mean": "",
  "defi.title": "Defibrilace",
  "defi.sync": "SYNC vyp.",
  "defi.energyLabel": "Energie",
  "defi.energyValue": "200 J",
  "defi.energyDown": "−",
  "defi.energyUp": "+",
  "defi.charge": "Nabít",
  "defi.shock": "VÝBOJ",
  "defi.status": "Připraveno",
  "pace.title": "Stimulace",
  "pace.state": "Vypnuto",
  "pace.rateLabel": "Frekvence /min",
  "pace.rateDown": "−",
  "pace.rateValue": "70",
  "pace.rateUp": "+",
  "pace.curLabel": "Proud mA",
  "pace.curDown": "−",
  "pace.curValue": "60",
  "pace.curUp": "+",
  "pace.button": "Spustit stimulaci",
};

/** Renders the screen of a language and orientation with everything attached: every source is available. */
function attachedScreen(language: "en" | "cs" | "uk", host = LANDSCAPE_HOST): RenderedScreen {
  const screen = renderScreen(language, host);
  screen.host.setPatient(monitoredPatient());
  return screen;
}

const STAGES: readonly (readonly [string, typeof LANDSCAPE_HOST, StageLayout])[] = [
  ["landscape", LANDSCAPE_HOST, LANDSCAPE_LAYOUT],
  ["portrait", PORTRAIT_HOST, PORTRAIT_LAYOUT],
];

describe("MonitorG1View regions", () => {
  it.each(STAGES)(
    "G1-STG-010 G1-STG-020 G1-STG-021 G1-STG-022 G1-STG-023 G1-STG-024 G1-STG-025 G1-STG-026 G1-STG-030 G1-STG-031 G1-STG-032 G1-STG-033 G1-STG-034 G1-STG-035 G1-STG-036 the %s screen draws every region of its layout at the rectangle of its table",
    (_name, host, layout) => {
      const screen = renderScreen("cs", host);
      const elements = regionElements(screen);
      const drawn = Object.keys(layout.regions).filter((name) => !UNDRAWN.has(name));
      expect(new Set(elements.keys())).toEqual(new Set(drawn));
      for (const [name, element] of elements) {
        expect(isRegionOf(layout, name), `${name} is a region of the layout`).toBe(true);
        if (isRegionOf(layout, name)) {
          expect(stageRectOf(element), name).toEqual(regionOf(layout, name));
        }
      }
      expect(
        screen.container
          .querySelector('[data-testid="monitor-g1"]')
          ?.getAttribute("data-orientation"),
      ).toBe(layout.orientation);
    },
  );

  it("G1-STG-014 G1-PLT-002 no rectangle changes between the start with no snapshot, nothing attached and everything attached", () => {
    const screen = renderScreen("en");
    const rectsOf = (): readonly (readonly [string, Rect])[] =>
      [...regionElements(screen)].map(([name, element]) => [name, stageRectOf(element)]);
    const before = rectsOf();
    screen.host.setPatient(patientWith());
    expect(rectsOf()).toEqual(before);
    screen.host.setPatient(attachedPatient());
    expect(rectsOf()).toEqual(before);
  });

  it("G1-STG-004 a resize across the square switches the layout at once, keeps the same elements and the same state", () => {
    const screen = attachedScreen("cs");
    const root = screen.container.querySelector<HTMLElement>('[data-testid="monitor-g1"]');
    const button = within(screen.container).getByRole("button", { name: "Změřit tlak" });
    expect(root?.dataset["orientation"]).toBe("landscape");
    expect(stageRectOf(button).width).toBe(164);
    screen.resize(PORTRAIT_HOST.width, PORTRAIT_HOST.height);
    expect(screen.container.querySelector('[data-testid="monitor-g1"]')).toBe(root);
    expect(root?.dataset["orientation"]).toBe("portrait");
    expect(within(screen.container).getByRole("button", { name: "Změřit tlak" })).toBe(button);
    expect(stageRectOf(button)).toEqual(PORTRAIT_LAYOUT.regions["nibp.button"]);
    expect(root?.style.width).toBe("390px");
    expect(root?.style.height).toBe("844px");
    screen.resize(LANDSCAPE_HOST.width, LANDSCAPE_HOST.height);
    expect(root?.dataset["orientation"]).toBe("landscape");
    expect(stageRectOf(button)).toEqual(LANDSCAPE_LAYOUT.regions["nibp.button"]);
  });
});

describe("MonitorG1View texts", () => {
  it.each(STAGES)(
    "G1-SCR-030 G1-SCR-031 G1-SCR-032 G1-SCR-033 G1-SCR-034 G1-SCR-035 G1-SCR-036 G1-PWR-004 the %s idle screen shows the Czech texts of the catalogue and the values of the patient",
    (_name, host) => {
      const screen = attachedScreen("cs", host);
      for (const [region, text] of Object.entries(CZECH_IDLE_TEXTS)) {
        expect(textAt(screen, region), region).toBe(text);
      }
    },
  );

  it("G1-SCR-030 the page has one visually hidden heading `Monitor-defibrillator` and no other title", () => {
    const screen = attachedScreen("cs");
    const headings = within(screen.container).getAllByRole("heading");
    expect(headings.map((heading) => heading.textContent)).toEqual(["Monitor-defibrilátor"]);
    expect(headings[0]?.style.display).toBe("");
    const visible = screen.container.textContent;
    expect(visible).not.toContain("Nabito");
    expect(visible).not.toContain("nabito");
  });

  it("G1-SCR-022 there is nothing else on the screen: every text is the text of a region or the hidden heading, and none says charged", () => {
    const screen = attachedScreen("cs");
    const leaves = [...regionElements(screen).values()].filter(
      (element) => element.querySelector("[data-region]") === null,
    );
    const heading = within(screen.container).getByRole("heading");
    const known = leaves.map((element) => element.textContent).join("") + heading.textContent;
    const sorted = (text: string): string => Array.from(text).sort().join("");
    expect(sorted(screen.container.textContent)).toBe(sorted(known));
    expect(screen.container.textContent).not.toMatch(/nabito/iu);
  });

  it("OQ-2601 the screen draws the language of the translator the host gives it and has no other source of language: the same screen is English, Czech or Ukrainian by that translator alone", () => {
    const names: ReadonlyMap<string, string> = new Map([
      ["en", "BP (NIBP)"],
      ["cs", "Tlak (NIBP)"],
      ["uk", "Тиск (NIBP)"],
    ]);
    for (const language of ["en", "cs", "uk"] as const) {
      const screen = attachedScreen(language);
      expect(textAt(screen, "nibp.name")).toBe(names.get(language));
      cleanupScreens();
    }
  });

  it("G1-SCR-037 the English and the Ukrainian screen draw a text in every region that has one in Czech", () => {
    for (const language of ["en", "uk"] as const) {
      const screen = attachedScreen(language);
      for (const [region, czech] of Object.entries(CZECH_IDLE_TEXTS)) {
        if (czech !== "") {
          expect(textAt(screen, region), `${language} ${region}`).not.toBe("");
        }
      }
      cleanupScreens();
    }
  });

  it("G1-SCR-036 G1-PLT-002 before the first snapshot every vital is the en dash and every source is missing", () => {
    const screen = renderScreen("cs");
    expect(textAt(screen, "ecg.number")).toBe("–");
    expect(textAt(screen, "spo2.number")).toBe("–");
    expect(textAt(screen, "co2.number")).toBe("–");
    expect(textAt(screen, "spo2.pulse")).toBe("Puls – /min");
    expect(textAt(screen, "co2.resp")).toBe("Dech – /min");
    expect(textAt(screen, "nibp.number")).toBe("–/–");
    expect(textAt(screen, "defi.status")).toBe("Připojte elektrody");
    expect(textAt(screen, "nibp.status")).toBe("Připojte manžetu");
  });

  it("G1-SCR-036 G1-PLT-001 a null vital reads the en dash, a whole number has no decimals and 0 stays 0", () => {
    const screen = renderScreen("en");
    screen.host.setPatient(
      monitoredPatient({ vitals: { hr: null, spo2: 97.6, etco2: 0, rr: null } }),
    );
    expect(textAt(screen, "ecg.number")).toBe("–");
    expect(textAt(screen, "spo2.number")).toBe("98");
    expect(textAt(screen, "co2.number")).toBe("0");
    expect(textAt(screen, "spo2.pulse")).toBe("PR – /min");
    expect(textAt(screen, "co2.resp")).toBe("RR – /min");
    screen.host.setPatient(monitoredPatient({ vitals: { hr: 180, rr: 60 } }));
    expect(textAt(screen, "ecg.number")).toBe("180");
    expect(textAt(screen, "spo2.pulse")).toBe("PR 180 /min");
    expect(textAt(screen, "co2.resp")).toBe("RR 60 /min");
  });

  it("G1-SCR-011 the number inside `PR N /min` is drawn Bold and the rest of the line plain", () => {
    const screen = attachedScreen("cs");
    const line = regionElements(screen).get("spo2.pulse");
    const bold = line?.querySelectorAll("span").item(1);
    expect(bold?.textContent).toBe("80");
    expect(line?.textContent).toBe("Puls 80 /min");
  });
});

describe("MonitorG1View states", () => {
  it("G1-SCR-021 G1-ECG-001 Pads is pressed and II is not; exactly one lead button is pressed", () => {
    const screen = attachedScreen("cs");
    const group = within(screen.container).getByRole("group", { name: "Svod EKG" });
    const buttons = within(group).getAllByRole("button");
    expect(
      buttons.map((button) => [button.textContent, button.getAttribute("aria-pressed")]),
    ).toEqual([
      ["Elektr.", "true"],
      ["II", "false"],
    ]);
  });

  it("G1-SCR-021 the SYNC toggle is not pressed at the start", () => {
    const screen = attachedScreen("cs");
    const sync = within(screen.container).getByRole("button", { name: "SYNC vyp." });
    expect(sync.getAttribute("aria-pressed")).toBe("false");
  });

  it("G1-SCR-015 G1-PLT-002 with nothing attached Charge and Measure BP are disabled, SHOCK is disabled whatever is attached", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(patientWith());
    const view = within(screen.container);
    expect(view.getByRole("button", { name: "Nabít" })).toHaveProperty("disabled", true);
    expect(view.getByRole("button", { name: "Změřit tlak" })).toHaveProperty("disabled", true);
    expect(view.getByRole("button", { name: "VÝBOJ" })).toHaveProperty("disabled", true);
    expect(textAt(screen, "defi.status")).toBe("Připojte elektrody");
    expect(textAt(screen, "nibp.status")).toBe("Připojte manžetu");
    screen.host.setPatient(attachedPatient());
    expect(view.getByRole("button", { name: "Nabít" })).toHaveProperty("disabled", false);
    expect(view.getByRole("button", { name: "Změřit tlak" })).toHaveProperty("disabled", false);
    expect(view.getByRole("button", { name: "VÝBOJ" })).toHaveProperty("disabled", true);
    expect(textAt(screen, "defi.status")).toBe("Připraveno");
    expect(textAt(screen, "nibp.status")).toBe("Měří se jen na vyžádání");
    screen.host.setPatient(patientWith({ attachments: { pads: true } }));
    expect(view.getByRole("button", { name: "Nabít" })).toHaveProperty("disabled", false);
    expect(view.getByRole("button", { name: "Změřit tlak" })).toHaveProperty("disabled", true);
  });

  it("G1-SCR-015 G1-PAC-005 only the four buttons that the missing facts or the missing charge disable are disabled; every other control is enabled", () => {
    const screen = renderScreen("cs");
    const disabled = [...screen.container.querySelectorAll("button")]
      .filter((button) => button.disabled)
      .map((button) => button.textContent);
    expect(disabled).toEqual(["Změřit tlak", "Nabít", "VÝBOJ", "Spustit stimulaci"]);
  });

  it("G1-SCR-019 the charge bar is empty at the start and its full width is the width inside the border of Charge", () => {
    const screen = attachedScreen("cs");
    const bar = regionElements(screen).get("defi.charge")?.querySelector<HTMLElement>("span");
    expect(bar?.style.width).toBe("0px");
    expect(bar?.getAttribute("aria-hidden")).toBe("true");
    expect(LANDSCAPE_LAYOUT.regions["defi.chargeBar"].width).toBe(
      LANDSCAPE_LAYOUT.regions["defi.charge"].width - 4,
    );
    expect(PORTRAIT_LAYOUT.regions["defi.chargeBar"].width).toBe(
      PORTRAIT_LAYOUT.regions["defi.charge"].width - 4,
    );
  });

  it("G1-PLT-015 G1-PAC-002 G1-PAC-003 G1-ECG-010 the presses of the steppers of the pacing block change their numbers while pacing is off, send no action and play no sound", () => {
    const screen = attachedScreen("cs");
    const block = within(within(screen.container).getByRole("region", { name: "Stimulace" }));
    fireEvent.click(block.getByRole("button", { name: "Zvýšit frekvenci" }));
    fireEvent.click(block.getByRole("button", { name: "Snížit proud" }));
    expect(textAt(screen, "pace.rateValue")).toBe("80");
    expect(textAt(screen, "pace.curValue")).toBe("55");
    expect(screen.host.actions.map((action) => action.type)).toEqual(["powerChanged"]);
    expect(screen.host.audio.calls).toEqual([]);
  });
});

describe("MonitorG1View accessibility", () => {
  it("G1-SCR-040 every control is a native button with an accessible name; the blocks are section landmarks; the traces are hidden from assistive technology", () => {
    const screen = attachedScreen("cs");
    const view = within(screen.container);
    const buttons = view.getAllByRole("button");
    expect(buttons).toHaveLength(13);
    for (const button of buttons) {
      expect(button.tagName).toBe("BUTTON");
      expect(button.getAttribute("type")).toBe("button");
    }
    expect(view.getByRole("region", { name: "Defibrilace" })).toBeTruthy();
    expect(view.getByRole("region", { name: "Stimulace" })).toBeTruthy();
    expect(view.getByRole("group", { name: "Svod EKG" })).toBeTruthy();
    for (const name of ["ecg.trace", "spo2.trace", "co2.trace"]) {
      expect(regionElements(screen).get(name)?.getAttribute("aria-hidden")).toBe("true");
    }
    for (const name of [
      "Snížit energii",
      "Zvýšit energii",
      "Snížit frekvenci",
      "Zvýšit frekvenci",
      "Snížit proud",
      "Zvýšit proud",
    ]) {
      expect(view.getByRole("button", { name })).toBeTruthy();
    }
  });

  it("G1-SCR-041 the reading and tab order is the order of the screen", () => {
    const screen = attachedScreen("cs");
    const names = within(screen.container)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent);
    expect(names).toEqual([
      "Elektr.",
      "II",
      "Změřit tlak",
      "SYNC vyp.",
      "Snížit energii",
      "Zvýšit energii",
      "Nabít",
      "VÝBOJ",
      "Snížit frekvenci",
      "Zvýšit frekvenci",
      "Snížit proud",
      "Zvýšit proud",
      "Spustit stimulaci",
    ]);
  });

  it("G1-SCR-042 the screen has no live region", () => {
    const screen = attachedScreen("cs");
    expect(
      screen.container.querySelector("[aria-live], [role='status'], [role='alert']"),
    ).toBeNull();
  });
});
