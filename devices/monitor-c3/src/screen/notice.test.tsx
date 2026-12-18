import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { click, dialPress, profileWith, rotate } from "../machine/harness.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { monitoredScreen } from "./monitoring-screen-rig.test-support.js";
import { basicScreen, placementScreen } from "./pacer-screen-rig.test-support.js";
import { markupOf } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function band(screen: MonitoredScreen): Element {
  return screen.byId("message-line");
}

function absent(screen: MonitoredScreen, id: string): boolean {
  return screen.view.container.querySelector(`[data-testid='${id}']`) === null;
}

/** The labels of the softkey line as the screen draws them. */
function labels(screen: MonitoredScreen): readonly (string | null)[] {
  return [...screen.byId("softkey-line").querySelectorAll("text")].map((text) => text.textContent);
}

/** Presses Event and reads the screen again. */
function notify(screen: MonitoredScreen): void {
  click(screen.harness, "event");
  screen.refresh();
}

describe("C3-OPT-001 the look of the notice over the monitoring view", () => {
  it("C3-OPT-001 C3-MSG-016 shows the single text Not Implemented, bold, centred at x 320, without a symbol, in the information style in the band y 406..454", () => {
    const screen = monitoredScreen(null);
    expect(absent(screen, "message-line")).toBe(true);
    notify(screen);
    expect(band(screen).getAttribute("data-style")).toBe("information");
    const texts = [...band(screen).querySelectorAll("text")];
    expect(texts.map((text) => text.textContent)).toEqual(["Not Implemented"]);
    expect([
      texts[0]?.getAttribute("x"),
      texts[0]?.getAttribute("text-anchor"),
      texts[0]?.getAttribute("font-size"),
    ]).toEqual(["320", "middle", "21"]);
    expect(band(screen).querySelector("[data-symbol]")).toBeNull();
    const rects = [...band(screen).querySelectorAll("rect")].map((rect) => [
      rect.getAttribute("y"),
      rect.getAttribute("height"),
    ]);
    expect(rects).toEqual([
      ["406", "1"],
      ["407", "48"],
    ]);
  });

  it.each(["default", "inverted"] as const)(
    "C3-OPT-001 C3-SCR-038 draws the information style of the %s palette: fill and text colour of the tokens",
    (palette: PaletteName) => {
      const screen = monitoredScreen(null, {
        setup: profileWith({ display: { colours: palette } }),
      });
      notify(screen);
      const theme = entryOf(SCREEN_THEME, palette);
      const [, fill] = band(screen).querySelectorAll("rect");
      expect(fill?.getAttribute("fill")).toBe(theme.messageInfoFill);
      expect(band(screen).querySelector("text")?.getAttribute("fill")).toBe(theme.messageInfoText);
    },
  );

  it("C3-OPT-001 keeps the softkey line, the curve fields and the status line as they are: nothing else on the screen changes", () => {
    const screen = monitoredScreen(null);
    const softkeys = labels(screen);
    const status = markupOf(screen.byId("status-line"));
    const curves = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map(
      (fill) => markupOf(fill),
    );
    notify(screen);
    expect(labels(screen)).toEqual(softkeys);
    expect(markupOf(screen.byId("status-line"))).toBe(status);
    expect(
      [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map((fill) =>
        markupOf(fill),
      ),
    ).toEqual(curves);
  });

  it("C3-OPT-019 takes the band away after 3.0 s, not before", () => {
    const screen = monitoredScreen(null);
    notify(screen);
    screen.harness.clock.advanceBy(2999);
    screen.refresh();
    expect(absent(screen, "message-line")).toBe(false);
    screen.harness.clock.advanceBy(1);
    screen.refresh();
    expect(absent(screen, "message-line")).toBe(true);
  });

  it("C3-OPT-001 C3-MSG-014 shows the text of the language of the session", () => {
    const screen = monitoredScreen(null, {
      setup: profileWith({ system: { language: "cs" } }),
      locale: "cs",
    });
    notify(screen);
    expect(screen.textOf("Není implementováno")).toBeTruthy();
  });

  it("C3-OPT-001 does not close an open menu: the main menu, the context menu and the notice are drawn together", () => {
    const screen = monitoredScreen(null);
    dialPress(screen.harness);
    screen.refresh();
    notify(screen);
    expect(absent(screen, "main-menu")).toBe(false);
    expect(absent(screen, "message-line")).toBe(false);
    click(screen.harness, "back");
    rotate(screen.harness, 1);
    dialPress(screen.harness);
    screen.refresh();
    expect(absent(screen, "context-menu")).toBe(false);
    notify(screen);
    expect(absent(screen, "message-line")).toBe(false);
    expect(absent(screen, "context-menu")).toBe(false);
  });
});

describe("C3-OPT-020 C3-MSG-018 the notice over the panel of a therapy mode", () => {
  it.each([
    ["aed", "therapy-panel"],
    ["manual", "therapy-panel"],
  ] as const)(
    "C3-OPT-020 SC-221 in %s mode the band covers the instruction line (y 406..454), the panel stays and the instruction returns unchanged after 3 s",
    (key, panelId) => {
      const screen = monitoredScreen(null, {}, key);
      // Every input removes the reminder of manual mode first (MA26): remove it before the instruction is read.
      click(screen.harness, "back");
      screen.refresh();
      const instruction = markupOf(screen.byId("instruction-line"));
      const panel = markupOf(screen.byId(panelId));
      const softkeys = labels(screen);
      notify(screen);
      expect(absent(screen, "instruction-line")).toBe(true);
      expect(band(screen).querySelector("text")?.textContent).toBe("Not Implemented");
      expect(markupOf(screen.byId(panelId))).toBe(panel);
      expect(labels(screen)).toEqual(softkeys);
      screen.harness.clock.advanceBy(3000);
      screen.refresh();
      expect(absent(screen, "message-line")).toBe(true);
      expect(markupOf(screen.byId("instruction-line"))).toBe(instruction);
    },
  );

  it("C3-OPT-020 C3-PAC-094 SC-221 in pacer mode the band covers the instruction line and the pacer panel stays", () => {
    const screen = basicScreen();
    const panel = markupOf(screen.byId("pacer-panel"));
    const instruction = markupOf(screen.byId("instruction-line"));
    notify(screen);
    expect(absent(screen, "instruction-line")).toBe(true);
    expect(band(screen).querySelector("text")?.textContent).toBe("Not Implemented");
    expect(markupOf(screen.byId("pacer-panel"))).toBe(panel);
    screen.harness.clock.advanceBy(3000);
    screen.refresh();
    expect(markupOf(screen.byId("instruction-line"))).toBe(instruction);
  });

  it("C3-OPT-016 C3-PAC-094 NI14 the placement picture shows no notice and keeps its softkey", () => {
    const screen = placementScreen();
    const picture = markupOf(screen.byId("pacer-placement"));
    notify(screen);
    expect(absent(screen, "message-line")).toBe(true);
    expect(markupOf(screen.byId("pacer-placement"))).toBe(picture);
  });
});
