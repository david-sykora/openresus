import { fireEvent, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import {
  ASYSTOLE,
  attachedPatient,
  monitoredPatient,
  patientWith,
} from "./patient.test-support.js";
import {
  LANDSCAPE_HOST,
  PORTRAIT_HOST,
  cleanupScreens,
  renderScreen,
} from "./render.test-support.js";
import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT } from "./screen/layout.js";
import { regionOf } from "./screen/regions.js";

import type { RenderedScreen } from "./render.test-support.js";
import type { StageLayout } from "./screen/layout.js";

afterEach(cleanupScreens);

/** The regions of the `Defibrillation` block whose rectangles never change (G1-DEF-016). */
const DEFI_REGIONS = [
  "defi.block",
  "defi.title",
  "defi.sync",
  "defi.well",
  "defi.energyDown",
  "defi.energyLabel",
  "defi.energyValue",
  "defi.energyUp",
  "defi.charge",
  "defi.shock",
  "defi.status",
] as const;

const STAGES: readonly (readonly [string, typeof LANDSCAPE_HOST, StageLayout])[] = [
  ["landscape", LANDSCAPE_HOST, LANDSCAPE_LAYOUT],
  ["portrait", PORTRAIT_HOST, PORTRAIT_LAYOUT],
];

/** The time a whole charge takes (G1-DEF-005). */
const CHARGE_MS = 2500;

/** The element at a region. */
function at(screen: RenderedScreen, region: string): HTMLElement {
  const element = screen.container.querySelector<HTMLElement>(`[data-region="${region}"]`);
  if (element === null) {
    throw new Error(`No element at ${region}`);
  }
  return element;
}

/** The button at a region; the element is narrowed, not asserted. */
function buttonAt(screen: RenderedScreen, region: string): HTMLButtonElement {
  const element = at(screen, region);
  if (!(element instanceof HTMLButtonElement)) {
    throw new Error(`The element at ${region} is not a button`);
  }
  return element;
}

/** The inline boxes of the regions of the block: position and size as the layout table gave them. */
function boxes(screen: RenderedScreen): readonly string[] {
  return DEFI_REGIONS.map((region) => {
    const { left, top, width, height } = at(screen, region).style;
    return `${region} ${left} ${top} ${width} ${height}`;
  });
}

/** The width of the fill of the charge bar in px. */
function fillOf(screen: RenderedScreen): number {
  const fill = at(screen, "defi.charge").querySelector<HTMLElement>("span");
  return Number.parseFloat(fill?.style.width ?? "NaN");
}

/** What the controls and the status line of the block show, in one line. */
function lookOf(screen: RenderedScreen): string {
  const enabled = (region: string): string => (buttonAt(screen, region).disabled ? "off" : "on");
  return [
    `sync ${at(screen, "defi.sync").textContent} ${enabled("defi.sync")}`,
    `energy ${at(screen, "defi.energyValue").textContent} ${enabled("defi.energyDown")}/${enabled("defi.energyUp")}`,
    `charge ${at(screen, "defi.charge").textContent} ${enabled("defi.charge")}`,
    `shock ${at(screen, "defi.shock").textContent} ${enabled("defi.shock")}`,
    `status ${at(screen, "defi.status").textContent}`,
  ].join(" | ");
}

/** A screen with the pads and the cuff attached. */
function withPads(host = LANDSCAPE_HOST): RenderedScreen {
  const screen = renderScreen("cs", host);
  screen.host.setPatient(attachedPatient());
  return screen;
}

/** Presses a control of the block by its region. */
function press(screen: RenderedScreen, region: string): void {
  fireEvent.click(at(screen, region));
}

describe("MonitorG1 defibrillation block", () => {
  it.each(STAGES)(
    "G1-DEF-016 G1-STG-025 G1-STG-035 the %s rectangles of the block and of every control are the same in every phase, with and without the pads, with SYNC on, and the status line keeps its height when it is empty",
    (_name, host, layout) => {
      const screen = withPads(host);
      const idle = boxes(screen);
      expect(idle).toEqual(
        DEFI_REGIONS.map((region) => {
          const { x, y, width, height } = regionOf(layout, region);
          const origin =
            region === "defi.block"
              ? { x: 0, y: 0 }
              : region === "defi.energyDown" ||
                  region === "defi.energyLabel" ||
                  region === "defi.energyValue" ||
                  region === "defi.energyUp"
                ? regionOf(layout, "defi.well")
                : regionOf(layout, "defi.block");
          return `${region} ${String(x - origin.x)}px ${String(y - origin.y)}px ${String(width)}px ${String(height)}px`;
        }),
      );
      press(screen, "defi.charge");
      screen.host.clock.advanceBy(1000);
      expect(boxes(screen)).toEqual(idle);
      screen.host.clock.advanceBy(CHARGE_MS);
      expect(at(screen, "defi.status").textContent).toBe("");
      expect(boxes(screen)).toEqual(idle);
      press(screen, "defi.sync");
      press(screen, "defi.shock");
      expect(boxes(screen)).toEqual(idle);
      screen.host.clock.advanceBy(2_000);
      expect(at(screen, "defi.status").textContent).toBe("Synchronizovaný výboj podán: 200 J");
      expect(boxes(screen)).toEqual(idle);
      press(screen, "defi.charge");
      expect(boxes(screen)).toEqual(idle);
      screen.host.setPatient(patientWith());
      expect(boxes(screen)).toEqual(idle);
    },
  );

  it("G1-DEF-001 G1-DEF-003 the well shows Energy and N J; each press of − and + changes the value at once, the ends of the list change nothing", () => {
    const screen = withPads();
    expect(at(screen, "defi.energyLabel").textContent).toBe("Energie");
    expect(at(screen, "defi.energyValue").textContent).toBe("200 J");
    press(screen, "defi.energyDown");
    expect(at(screen, "defi.energyValue").textContent).toBe("170 J");
    press(screen, "defi.energyUp");
    press(screen, "defi.energyUp");
    expect(at(screen, "defi.energyValue").textContent).toBe("360 J");
    press(screen, "defi.energyUp");
    expect(at(screen, "defi.energyValue").textContent).toBe("360 J");
    expect(buttonAt(screen, "defi.energyUp").disabled).toBe(false);
    const view = within(screen.container);
    expect(view.getByRole("button", { name: "Snížit energii" })).toBe(
      at(screen, "defi.energyDown"),
    );
    expect(view.getByRole("button", { name: "Zvýšit energii" })).toBe(at(screen, "defi.energyUp"));
  });

  it("G1-DEF-002 G1-DEF-004 G1-DEF-006 G1-DEF-007 G1-DEF-009 G1-DEF-010 the controls and the status line in every phase: idle, charging, charged, after a shock, after Disarm", () => {
    const screen = withPads();
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J on/on | charge Nabít on | shock VÝBOJ off | status Připraveno",
    );
    press(screen, "defi.charge");
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J off/off | charge Nabít off | shock VÝBOJ off | status Nabíjení… 0 %",
    );
    screen.host.clock.advanceBy(1000);
    expect(lookOf(screen)).toContain("status Nabíjení… 40 %");
    screen.host.clock.advanceBy(CHARGE_MS);
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J off/off | charge Vybít on | shock VÝBOJ on | status ",
    );
    press(screen, "defi.shock");
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J on/on | charge Nabít on | shock VÝBOJ off | status Výboj podán: 200 J",
    );
    press(screen, "defi.charge");
    screen.host.clock.advanceBy(CHARGE_MS);
    press(screen, "defi.charge");
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J on/on | charge Nabít on | shock VÝBOJ off | status Vybito bez výboje",
    );
    expect(screen.host.actions.map((action) => action.type)).toEqual([
      "powerChanged",
      "defibrillate",
    ]);
  });

  it("G1-DEF-012 without the pads Charge is disabled and the status line reads Attach the pads; − + and SYNC stay usable", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(patientWith());
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J on/on | charge Nabít off | shock VÝBOJ off | status Připojte elektrody",
    );
    press(screen, "defi.charge");
    expect(at(screen, "defi.status").textContent).toBe("Připojte elektrody");
    press(screen, "defi.sync");
    expect(at(screen, "defi.sync").textContent).toBe("SYNC zap.");
    screen.host.setPatient(attachedPatient());
    expect(at(screen, "defi.status").textContent).toBe("Připraveno");
    expect(buttonAt(screen, "defi.charge").disabled).toBe(false);
  });

  it.each(STAGES)(
    "G1-SCR-019 G1-DEF-006 the %s charge bar is empty when idle, fills with the charge in percent of the width inside the border and stays full while charged",
    (_name, host, layout) => {
      const full = regionOf(layout, "defi.chargeBar").width;
      const screen = withPads(host);
      expect(fillOf(screen)).toBe(0);
      press(screen, "defi.charge");
      expect(fillOf(screen)).toBe(0);
      screen.host.clock.advanceBy(1000);
      expect(fillOf(screen)).toBe(Math.round((full * 40) / 100));
      screen.host.clock.advanceBy(1400);
      expect(fillOf(screen)).toBe(Math.round((full * 96) / 100));
      screen.host.clock.advanceBy(100);
      expect(fillOf(screen)).toBe(full);
      screen.host.clock.advanceBy(60_000);
      expect(fillOf(screen)).toBe(full);
      press(screen, "defi.charge");
      expect(fillOf(screen)).toBe(0);
    },
  );

  it.each(STAGES)(
    "G1-SCR-019 G1-DEF-016 the %s charge bar region lies inside the 2 px border along the bottom edge of Charge: 8 px high, as wide as the inside",
    (_name, _host, layout) => {
      const button = regionOf(layout, "defi.charge");
      const bar = regionOf(layout, "defi.chargeBar");
      expect(bar).toEqual({
        x: button.x + 2,
        y: button.y + button.height - 2 - 8,
        width: button.width - 4,
        height: 8,
      });
    },
  );

  it("G1-DEF-007 G1-SCR-017 the armed pulse belongs to the enabled SHOCK: the button is enabled exactly while a charge is held", () => {
    const screen = withPads();
    const shock = buttonAt(screen, "defi.shock");
    expect(shock.disabled).toBe(true);
    press(screen, "defi.charge");
    expect(shock.disabled).toBe(true);
    screen.host.clock.advanceBy(CHARGE_MS);
    expect(shock.disabled).toBe(false);
    press(screen, "defi.charge");
    expect(shock.disabled).toBe(true);
  });

  it("G1-DEF-007 while charged nothing but SHOCK and Disarm shows the charge: no charged text, no energy text, no counter", () => {
    const screen = withPads();
    press(screen, "defi.charge");
    screen.host.clock.advanceBy(CHARGE_MS);
    const text = at(screen, "defi.block").textContent;
    expect(text).not.toMatch(/nabito|nabit[eé]|charged/iu);
    expect(text).toBe("DefibrilaceSYNC vyp.−Energie200 J+VybítVÝBOJ");
  });

  it("G1-SYN-001 G1-SYN-002 G1-SCR-021 the toggle reads SYNC off or SYNC on, is pressed while SYNC is on and is enabled in every phase", () => {
    const screen = withPads();
    const toggle = buttonAt(screen, "defi.sync");
    expect([toggle.textContent, toggle.getAttribute("aria-pressed")]).toEqual([
      "SYNC vyp.",
      "false",
    ]);
    press(screen, "defi.sync");
    expect([toggle.textContent, toggle.getAttribute("aria-pressed")]).toEqual([
      "SYNC zap.",
      "true",
    ]);
    press(screen, "defi.charge");
    expect(toggle.disabled).toBe(false);
    screen.host.clock.advanceBy(CHARGE_MS);
    expect(toggle.disabled).toBe(false);
    press(screen, "defi.sync");
    expect(toggle.textContent).toBe("SYNC vyp.");
    expect(screen.host.actions.filter((action) => action.type === "syncChanged")).toMatchObject([
      { on: true },
      { on: false },
    ]);
  });

  it("G1-SYN-007 G1-SYN-006 while a synchronised shock waits the block looks charged; without a QRS after 2 s the status reads No QRS – shock not delivered and the charge is kept", () => {
    const screen = renderScreen("cs");
    screen.host.setPatient(attachedPatient({ rhythm: ASYSTOLE }));
    press(screen, "defi.charge");
    screen.host.clock.advanceBy(CHARGE_MS);
    press(screen, "defi.sync");
    const charged = lookOf(screen).replace("SYNC vyp.", "SYNC zap.");
    press(screen, "defi.shock");
    expect(lookOf(screen)).toBe(charged);
    screen.host.clock.advanceBy(1950);
    expect(lookOf(screen)).toBe(charged);
    screen.host.clock.advanceBy(50);
    expect(lookOf(screen)).toBe(
      "sync SYNC zap. on | energy 200 J off/off | charge Vybít on | shock VÝBOJ on | status Bez QRS – výboj nepodán",
    );
    expect(fillOf(screen)).toBe(156);
  });

  it("G1-SYN-005 a synchronised shock leaves the status Sync shock delivered: 200 J and SYNC on", () => {
    const screen = withPads();
    press(screen, "defi.sync");
    press(screen, "defi.charge");
    screen.host.clock.advanceBy(CHARGE_MS);
    press(screen, "defi.shock");
    screen.host.clock.advanceBy(1000);
    expect(at(screen, "defi.status").textContent).toBe("Synchronizovaný výboj podán: 200 J");
    expect(at(screen, "defi.sync").textContent).toBe("SYNC zap.");
  });

  it("G1-DEF-013 the pads taken off during a charge remove it: the controls return to idle and the status line reads Attach the pads", () => {
    const screen = withPads();
    press(screen, "defi.charge");
    screen.host.clock.advanceBy(CHARGE_MS);
    screen.host.setPatient(patientWith());
    expect(lookOf(screen)).toBe(
      "sync SYNC vyp. on | energy 200 J on/on | charge Nabít off | shock VÝBOJ off | status Připojte elektrody",
    );
    expect(fillOf(screen)).toBe(0);
  });
});

/** The canvases of a trace band. */
function canvasesIn(screen: RenderedScreen, region: string): number {
  return at(screen, region).querySelectorAll("canvas").length;
}

describe("MonitorG1 sync marker layer", () => {
  it.each(STAGES)(
    "G1-SYN-003 OQ-2613 the %s ECG band has a second canvas for the markers only while SYNC is on and the ECG source is available; the other bands never have one",
    (_name, host) => {
      const screen = renderScreen("cs", host);
      screen.host.setPatient(monitoredPatient());
      expect(canvasesIn(screen, "ecg.trace")).toBe(1);
      press(screen, "defi.sync");
      expect(canvasesIn(screen, "ecg.trace")).toBe(2);
      expect(canvasesIn(screen, "spo2.trace")).toBe(1);
      expect(canvasesIn(screen, "co2.trace")).toBe(1);
      screen.host.setPatient(patientWith());
      expect(canvasesIn(screen, "ecg.trace")).toBe(1);
      screen.host.setPatient(monitoredPatient());
      expect(canvasesIn(screen, "ecg.trace")).toBe(2);
      press(screen, "defi.sync");
      expect(canvasesIn(screen, "ecg.trace")).toBe(1);
    },
  );
});
