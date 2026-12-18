import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { ECG12_PATIENT } from "../machine/ecg12-rig.test-support.js";
import { click, send } from "../machine/harness.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { textsIn } from "./ecg12/ecg12-dom.test-support.js";
import {
  advanceScreen,
  ecg12Screen,
  measuredEcg12,
} from "./ecg12/ecg12-screen-rig.test-support.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(() => {
  installCanvasStub();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function profile(count: number): MonitorC3SetupProfile {
  const destinations = Array.from({ length: count }, (_, index) => ({
    name: `Dest ${String(index)}`,
    kind: index % 2 === 0 ? ("fax" as const) : ("server" as const),
  }));
  return { ...monitorC3FactoryProfile, telemetry: { destinations, defaultDestination: null } };
}

function dialogScreen(count: number): MonitoredScreen {
  const screen = ecg12Screen(ECG12_PATIENT, { setup: profile(count) });
  measuredEcg12(screen);
  click(screen.harness, "soft4");
  screen.refresh();
  return screen;
}

describe("the destination dialog (SC-238, C3-TX-003, C3-TX-004)", () => {
  it("C3-TX-003 draws the title, the header and one row per destination with the first highlighted", () => {
    const screen = dialogScreen(3);
    const dialog = screen.byId("ecg12-destination-dialog");
    const texts = textsIn(dialog).map((text) => text.content);
    expect(texts).toContain("Telemetry - Select destination");
    expect(texts).toContain("Name/destination");
    expect(texts).toContain("Type");
    const rows = screen.view.container.querySelectorAll('[data-testid="ecg12-destination-row"]');
    expect(rows).toHaveLength(3);
    expect(Array.from(rows).map((row) => row.getAttribute("data-state"))).toEqual([
      "highlight",
      "plain",
      "plain",
    ]);
  });

  it("C3-TX-004 shows the name left and the type text right", () => {
    const screen = dialogScreen(2);
    const texts = textsIn(screen.byId("ecg12-destination-dialog")).map((text) => text.content);
    expect(texts).toEqual(expect.arrayContaining(["Dest 0", "Fax", "Dest 1", "Server"]));
  });

  it("C3-TX-004 shows at most 11 rows and scrolls with the highlight", () => {
    const screen = dialogScreen(14);
    const rowsNow = (): readonly string[] =>
      textsIn(screen.byId("ecg12-destination-dialog"))
        .map((text) => text.content)
        .filter((content) => content.startsWith("Dest "));
    expect(rowsNow()).toHaveLength(11);
    expect(rowsNow().at(-1)).toBe("Dest 10");
    for (let step = 0; step < 11; step += 1) {
      send(screen.harness, { type: "dial.rotate", delta: 1 });
    }
    screen.refresh();
    expect(rowsNow().at(0)).toBe("Dest 1");
    expect(rowsNow().at(-1)).toBe("Dest 11");
  });

  it("C3-TX-003 the dialog stands over the grid and above band line 1", () => {
    const screen = dialogScreen(1);
    const frame = screen.byId("ecg12-destination-dialog").querySelector("rect");
    expect(Number(frame?.getAttribute("y")) + Number(frame?.getAttribute("height"))).toBeLessThan(
      406,
    );
  });
});

describe("the transmission symbol (SC-239..SC-241, C3-TX-008)", () => {
  function symbol(screen: MonitoredScreen): Element | null {
    return screen.byId("status-line").querySelector('[data-symbol="ecg12-transmission"]');
  }

  it("C3-TX-008 shows no symbol before a transmission", () => {
    const screen = dialogScreen(1);
    expect(symbol(screen)).toBeNull();
  });

  it("C3-TX-008 shows the dimmed symbol while connecting, flashing at 0.5 s", () => {
    const screen = dialogScreen(1);
    click(screen.harness, "soft6");
    screen.refresh();
    expect(symbol(screen)?.getAttribute("data-phase")).toBe("connecting");
    expect(symbol(screen)?.getAttribute("stroke-opacity")).toBe("0.5");
    advanceScreen(screen, 500);
    expect(symbol(screen)).toBeNull();
    advanceScreen(screen, 500);
    expect(symbol(screen)?.getAttribute("data-phase")).toBe("connecting");
  });

  it("C3-TX-008 shows the solid symbol with the arrow mark while sending", () => {
    const screen = dialogScreen(1);
    click(screen.harness, "soft6");
    advanceScreen(screen, 3100);
    expect(symbol(screen)?.getAttribute("data-phase")).toBe("sending");
    expect(symbol(screen)?.getAttribute("stroke-opacity")).toBe("1");
    expect(symbol(screen)?.querySelector('[data-mark="arrow"]')).not.toBeNull();
  });

  it("C3-TX-009 shows the steady tick for 10 s after the end and then no symbol", () => {
    const screen = dialogScreen(1);
    click(screen.harness, "soft6");
    advanceScreen(screen, 8000);
    expect(symbol(screen)?.getAttribute("data-phase")).toBe("succeeded");
    expect(symbol(screen)?.querySelector('[data-mark="tick"]')).not.toBeNull();
    advanceScreen(screen, 9999);
    expect(symbol(screen)).not.toBeNull();
    advanceScreen(screen, 1);
    expect(symbol(screen)).toBeNull();
  });
});

describe("the texts of the area (C3-TX-001, C3-TX-016)", () => {
  it("C3-TX-016 the dialog and message texts are the catalogue texts of the specification", () => {
    const screen = dialogScreen(1);
    const texts = textsIn(screen.byId("ecg12-destination-dialog")).map((text) => text.content);
    expect(texts).toEqual(
      expect.arrayContaining(["Telemetry - Select destination", "Name/destination", "Type"]),
    );
    click(screen.harness, "soft6");
    advanceScreen(screen, 8000);
    const line = screen.view.container.querySelector('[data-testid="message-line"]');
    expect(line?.textContent).toBe("D-ECG transmission was successful");
  });

  it("C3-TX-001 a 12-lead ECG is sent from the measured state to one destination of the profile: one device row, no log entry", () => {
    const screen = dialogScreen(2);
    click(screen.harness, "soft6");
    advanceScreen(screen, 8000);
    const sent = screen.harness.actions.filter((action) => action.type === "reportTransmitted");
    expect(sent).toHaveLength(1);
    expect(screen.harness.effects.filter((effect) => effect.type === "logEvent")).toEqual([]);
  });
});
