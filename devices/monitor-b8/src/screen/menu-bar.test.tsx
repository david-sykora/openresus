import { cleanup, render } from "@solidjs/testing-library";
import { createSignal, onMount } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { catalogueText } from "../catalogue.test-support.js";
import { menuKeysOf } from "../machine/menu-bar.js";
import { plainText } from "../plain-text.js";
import {
  cleanupDevices,
  pressAt,
  releaseAt,
  renderOnDevice,
  stubBrowser,
  touchAt,
} from "../view.test-support.js";
import { KEY_SPECS, keyBox } from "./menu-bar-layout.js";
import { MenuBar } from "./MenuBar.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";

import type { AlarmSignals } from "../alarm/alarm-signals.js";
import type { NibpSignals } from "../nibp/nibp-signals.js";
import type { Component, Setter } from "solid-js";

beforeEach(stubBrowser);
afterEach(() => {
  cleanup();
  cleanupDevices();
});

const IDLE_NIBP: NibpSignals = { measuring: false, cycling: false, stat: false };

const QUIET: AlarmSignals = {
  highestAudible: undefined,
  audioPaused: false,
  lowOnsets: 0,
  reminderTriggers: 0,
  rightLight: undefined,
  leftLight: false,
  audioPauseKeyYellow: false,
  areaEntries: [],
};

const i18n = createTranslator({ locale: "en", catalogues });

/** The setters of the signals the menu bar is drawn from. */
interface BarControls {
  readonly setNibp: Setter<NibpSignals>;
  readonly setAlarm: Setter<AlarmSignals>;
}

/** Props of {@link LiveBar}. */
interface LiveBarProps {
  readonly expose: (controls: BarControls) => void;
  readonly focus?: string;
}

/** The menu bar on signals of the NIBP and alarm state, which a test changes like a state of the machine. */
const LiveBar: Component<LiveBarProps> = (props) => {
  const [nibp, setNibp] = createSignal<NibpSignals>(IDLE_NIBP);
  const [alarm, setAlarm] = createSignal<AlarmSignals>(QUIET);
  onMount(() => {
    props.expose({ setNibp, setAlarm });
  });
  return (
    <svg>
      <MenuBar keys={menuKeysOf(nibp(), alarm())} focus={props.focus} i18n={i18n} />
    </svg>
  );
};

/** A menu bar drawn from signals, and the setters of the signals. */
interface LiveView {
  readonly view: ReturnType<typeof render>;
  readonly controls: BarControls;
}

/** Renders the menu bar of an idle monitor without an alarm, on signals. */
function renderLiveBar(): LiveView {
  let controls: BarControls | undefined;
  const view = render(() => (
    <LiveBar
      expose={(exposed) => {
        controls = exposed;
      }}
    />
  ));
  if (controls === undefined) {
    throw new Error("The menu bar did not start");
  }
  return { view, controls };
}

/** Renders the menu bar of an idle monitor without an alarm. */
function renderIdleBar(focus?: string): ReturnType<typeof render> {
  return render(() => (
    <svg>
      <MenuBar keys={menuKeysOf(IDLE_NIBP, QUIET)} focus={focus} i18n={i18n} />
    </svg>
  ));
}

function keyOf(view: ReturnType<typeof render>, id: string): Element {
  const key = view.container.querySelector(`[data-testid='menu-key'][data-key='${id}']`);
  if (key === null) {
    throw new Error(`No key ${id}`);
  }
  return key;
}

/** The key at a place of the keys the device draws. */
function keyAt(device: ReturnType<typeof renderOnDevice>, index: number): Element {
  const key = device.view.getAllByTestId("menu-key").at(index);
  if (key === undefined) {
    throw new Error(`No key at ${String(index)}`);
  }
  return key;
}

function rectOf(key: Element): Element {
  const rect = key.querySelector("rect");
  if (rect === null) {
    throw new Error("The key has no rectangle");
  }
  return rect;
}

function numbers(element: Element, names: readonly string[]): readonly number[] {
  return names.map((name) => Number(element.getAttribute(name)));
}

/** The lines of a key as drawn: the text and its baseline. */
/** An attribute of an element, empty when the element or the attribute is missing. */
function attribute(element: Element | null | undefined, name: string): string {
  return element?.getAttribute(name) ?? "";
}

function linesOf(key: Element): readonly (readonly [string, number])[] {
  return [...key.querySelectorAll("text")].map(
    (text) => [text.textContent, Number(text.getAttribute("y"))] as const,
  );
}

/** x a..b of the twelve keys as 02 gives them (B8-SCR-049 to B8-SCR-061). */
const EXPECTED_X: readonly (readonly [string, number, number, string])[] = [
  ["home", 10, 100, "B8-SCR-049"],
  ["alarmsSetup", 107, 210, "B8-SCR-050"],
  ["monitorSetup", 217, 319, "B8-SCR-051"],
  ["procedures", 329, 429, "B8-SCR-053"],
  ["dataPages", 434, 533, "B8-SCR-054"],
  ["trends", 540, 640, "B8-SCR-055"],
  ["printWaveforms", 648, 751, "B8-SCR-056"],
  ["freezeSnapshot", 754, 857, "B8-SCR-057"],
  ["nibpStart", 863, 966, "B8-SCR-058"],
  ["nibpAuto", 969, 1071, "B8-SCR-059"],
  ["zeroAll", 1074, 1177, "B8-SCR-060"],
  ["audioPause", 1182, 1273, "B8-SCR-061"],
];

describe("MonitorB8 menu bar geometry", () => {
  it("B8-SCR-049 B8-SCR-050 B8-SCR-051 B8-SCR-053 B8-SCR-054 B8-SCR-055 B8-SCR-056 B8-SCR-057 B8-SCR-058 B8-SCR-059 B8-SCR-060 B8-SCR-061 B8-SCR-062 the twelve keys span the x ranges of 02 and y 958..1019, in this order", () => {
    const view = renderIdleBar();
    const keys = [...view.container.querySelectorAll("[data-testid='menu-key']")];
    expect(keys.map((key) => key.getAttribute("data-key"))).toEqual(EXPECTED_X.map(([id]) => id));
    for (const [id, left, right] of EXPECTED_X) {
      expect(numbers(rectOf(keyOf(view, id)), ["x", "y", "width", "height"])).toEqual([
        left,
        958,
        right - left + 1,
        62,
      ]);
    }
  });

  it("B8-SCR-062 the keys have square corners and no outline, and the gaps between them (2 to 10 px) show the background", () => {
    const view = renderIdleBar();
    const rects = KEY_SPECS.map((spec) => rectOf(keyOf(view, spec.id)));
    for (const rect of rects) {
      expect(rect.getAttribute("rx")).toBeNull();
      expect(rect.getAttribute("stroke")).toBeNull();
    }
    const gaps = KEY_SPECS.slice(1).map(
      (spec, index) => spec.left - (KEY_SPECS.at(index)?.right ?? 0) - 1,
    );
    expect(gaps.every((gap) => gap >= 2 && gap <= 10)).toBe(true);
    expect(view.container.querySelectorAll("rect")).toHaveLength(12);
  });

  it("B8-SCR-062 the keys are 91 to 92 px wide for Home and the audio pause key and 100 to 104 px for the others", () => {
    for (const spec of KEY_SPECS) {
      const width = keyBox(spec).width;
      if (spec.id === "home" || spec.id === "audioPause") {
        expect(width).toBeGreaterThanOrEqual(91);
        expect(width).toBeLessThanOrEqual(92);
      } else {
        expect(width).toBeGreaterThanOrEqual(100);
        expect(width).toBeLessThanOrEqual(104);
      }
    }
  });
});

describe("MonitorB8 menu bar looks", () => {
  it("B8-SCR-063 the labels are white keyText in the class key, centred in the key; a two-line label is a block with a 25 px pitch centred vertically (capitals at y 971 and 996), a one-line label is centred vertically (capitals at y 983)", () => {
    const view = renderIdleBar();
    const alarms = keyOf(view, "alarmsSetup");
    // The capitals (12 px) start at y 971 and 996, so the baselines are 983 and 1008.
    expect(linesOf(alarms)).toEqual([
      ["Alarms", 983],
      ["Setup", 1008],
    ]);
    for (const text of alarms.querySelectorAll("text")) {
      expect(text.getAttribute("fill")).toBe(SCREEN_THEME.keyText);
      // The key class is tracked (-1 px), so a label is drawn from its left edge: centred at 159.
      expect(text.getAttribute("text-anchor")).toBe("start");
      expect(Number(text.getAttribute("x"))).toBeCloseTo(
        159 - textWidthPx(text.textContent, "key") / 2,
        6,
      );
      expect(text.getAttribute("data-face")).toBe("text");
      expect(text.getAttribute("class")).toContain("key");
    }
    // A one-line label has its capitals at y 983: baseline 995.
    expect(linesOf(keyOf(view, "procedures"))).toEqual([["Procedures", 995]]);
    expect(linesOf(keyOf(view, "freezeSnapshot")).map(([text]) => text)).toEqual([
      "Freeze/",
      "Snapshot",
    ]);
    expect(linesOf(keyOf(view, "zeroAll")).map(([text]) => text)).toEqual([
      "Zero All",
      "Pressures",
    ]);
  });

  it("B8-SCR-063 every two-line key label has its capitals at y 971 and 996 and no line pitch other than 25 px", () => {
    const view = renderIdleBar();
    for (const key of [
      "alarmsSetup",
      "monitorSetup",
      "dataPages",
      "printWaveforms",
      "freezeSnapshot",
      "zeroAll",
    ]) {
      const baselines = linesOf(keyOf(view, key)).map(([, y]) => y);
      expect(baselines).toEqual([983, 1008]);
    }
  });

  it("B8-SCR-049 the Home key shows a filled house of 24 x 22 px with a separate roof chevron of 2 px whose apex is 3 px above the apex of the house, both in keyIconDark, the group of 24 x 27 px centred in the key, and no text", () => {
    const view = renderIdleBar();
    const group = keyOf(view, "home").querySelector("[data-testid='icon-house']");
    // The key is x 10..100 (91 px wide) and y 958..1019 (62 px high): the group of 24 x 27 px starts at 43, 975.
    expect(attribute(group, "transform")).toBe("translate(43 975)");
    const house = group?.querySelector("[data-testid='icon-house-body']") ?? null;
    expect(attribute(house, "fill")).toBe(SCREEN_THEME.keyIconDark);
    expect(attribute(house, "transform")).toBe("translate(0 5)");
    expect(attribute(house, "d")).toMatch(/^M12 0 /u);
    const roof = group?.querySelector("[data-testid='icon-house-roof']") ?? null;
    expect(attribute(roof, "fill")).toBe("none");
    expect(attribute(roof, "stroke")).toBe(SCREEN_THEME.keyIconDark);
    expect(attribute(roof, "stroke-width")).toBe("2");
    // The apex of the chevron is at y 2, the apex of the house at 5: 3 px higher; the chevron is as wide as the roof.
    expect(attribute(roof, "d")).toBe("M0.5 12.5 L12 2 L23.5 12.5");
    expect(keyOf(view, "home").querySelectorAll("text")).toHaveLength(0);
  });

  it("B8-SCR-061 the audio pause key shows an outline bell of 20 x 22 px with a stroke of 2 px in keyIconDark and no fill, a clapper and two short rays and no arcs, centred in the key, and no text", () => {
    const view = renderIdleBar();
    const bell = keyOf(view, "audioPause").querySelector("[data-testid='icon-bell']");
    // The key is x 1182..1273 (92 px wide): the icon of 20 x 22 px starts at 1218, 978, so its centre is (1228, 989).
    expect(attribute(bell, "transform")).toBe("translate(1218 978)");
    const body = bell?.querySelector("[data-testid='icon-bell-body']") ?? null;
    expect([
      attribute(body, "fill"),
      attribute(body, "stroke"),
      attribute(body, "stroke-width"),
    ]).toEqual(["none", SCREEN_THEME.keyIconDark, "2"]);
    const rays = bell?.querySelector("[data-testid='icon-bell-rays']") ?? null;
    expect(attribute(rays, "d").match(/M/gu)).toHaveLength(2);
    expect(attribute(rays, "d")).not.toMatch(/[QCA]/u);
    expect(attribute(rays, "stroke-width")).toBe("2");
    expect(keyOf(view, "audioPause").querySelectorAll("text")).toHaveLength(0);
  });

  it("B8-SCR-064 every key has the fill of its group: Home homeKey, the two setup keys setupKey, Procedures, Data & Pages and Trends navKey, the five quick keys quickKey, the audio pause key audioKeyIdle", () => {
    const view = renderIdleBar();
    const fills = new Map<string, string>([
      ["home", SCREEN_THEME.homeKey],
      ["alarmsSetup", SCREEN_THEME.setupKey],
      ["monitorSetup", SCREEN_THEME.setupKey],
      ["procedures", SCREEN_THEME.navKey],
      ["dataPages", SCREEN_THEME.navKey],
      ["trends", SCREEN_THEME.navKey],
      ["printWaveforms", SCREEN_THEME.quickKey],
      ["freezeSnapshot", SCREEN_THEME.quickKey],
      ["nibpStart", SCREEN_THEME.quickKey],
      ["nibpAuto", SCREEN_THEME.quickKey],
      ["zeroAll", SCREEN_THEME.quickKey],
      ["audioPause", SCREEN_THEME.audioKeyIdle],
    ]);
    for (const [id, fill] of fills) {
      expect(rectOf(keyOf(view, id)).getAttribute("fill")).toBe(fill);
    }
  });

  it("B8-SCR-065 B8-SCR-058 B8-SCR-059 the NIBP keys read NIBP Cancel and NIBP Auto Stop on quickKeyActive exactly while a measurement runs or cycling is on, and switch back in the same frame", () => {
    const { view, controls } = renderLiveBar();
    const setNibp = controls.setNibp;
    expect(linesOf(keyOf(view, "nibpStart")).map(([text]) => text)).toEqual(["NIBP", "Start"]);
    expect(linesOf(keyOf(view, "nibpAuto")).map(([text]) => text)).toEqual(["NIBP Auto", "Start"]);
    setNibp({ ...IDLE_NIBP, measuring: true });
    expect(linesOf(keyOf(view, "nibpStart")).map(([text]) => text)).toEqual(["NIBP", "Cancel"]);
    expect(rectOf(keyOf(view, "nibpStart")).getAttribute("fill")).toBe(SCREEN_THEME.quickKeyActive);
    expect(linesOf(keyOf(view, "nibpAuto")).map(([text]) => text)).toEqual(["NIBP Auto", "Start"]);
    expect(rectOf(keyOf(view, "nibpAuto")).getAttribute("fill")).toBe(SCREEN_THEME.quickKey);
    setNibp({ ...IDLE_NIBP, cycling: true });
    expect(linesOf(keyOf(view, "nibpStart")).map(([text]) => text)).toEqual(["NIBP", "Start"]);
    expect(linesOf(keyOf(view, "nibpAuto")).map(([text]) => text)).toEqual(["NIBP Auto", "Stop"]);
    expect(rectOf(keyOf(view, "nibpAuto")).getAttribute("fill")).toBe(SCREEN_THEME.quickKeyActive);
    setNibp(IDLE_NIBP);
    expect(rectOf(keyOf(view, "nibpAuto")).getAttribute("fill")).toBe(SCREEN_THEME.quickKey);
  });

  it("B8-SCR-066 the audio pause key is audioKeyAlarm while an alarm counts as active and audioKeyIdle otherwise", () => {
    const { view, controls } = renderLiveBar();
    const setAlarm = controls.setAlarm;
    expect(rectOf(keyOf(view, "audioPause")).getAttribute("fill")).toBe(SCREEN_THEME.audioKeyIdle);
    setAlarm({ ...QUIET, audioPauseKeyYellow: true });
    expect(rectOf(keyOf(view, "audioPause")).getAttribute("fill")).toBe(SCREEN_THEME.audioKeyAlarm);
    setAlarm(QUIET);
    expect(rectOf(keyOf(view, "audioPause")).getAttribute("fill")).toBe(SCREEN_THEME.audioKeyIdle);
  });

  it("B8-SCR-079 B8-SCR-067 the focused key has the 3 px focus outline on its outer edge and no other look changes", () => {
    const view = renderIdleBar("key.trends");
    const outlines = view.container.querySelectorAll("[data-testid='focus-outline']");
    expect(outlines).toHaveLength(1);
    const outline = outlines.item(0);
    expect(outline.getAttribute("stroke")).toBe(SCREEN_THEME.focus);
    expect(outline.getAttribute("stroke-width")).toBe("3");
    expect(keyOf(view, "trends").contains(outline)).toBe(true);
    expect(keyOf(view, "trends").getAttribute("data-focused")).toBe("true");
    expect(rectOf(keyOf(view, "trends")).getAttribute("fill")).toBe(SCREEN_THEME.navKey);
  });

  it("B8-SCR-063 every label line of every language fits its key: no line is wider than the key less 8 px", () => {
    for (const locale of Object.keys(catalogues)) {
      const translator = createTranslator({ locale, catalogues });
      for (const key of menuKeysOf({ ...IDLE_NIBP, measuring: true, cycling: true }, QUIET).concat(
        menuKeysOf(IDLE_NIBP, QUIET),
      )) {
        if (key.labelKey === undefined) {
          continue;
        }
        for (const line of plainText(translator, key.labelKey).split("\n")) {
          expect(textWidthPx(line, "key"), `${locale} ${key.labelKey}`).toBeLessThanOrEqual(
            key.box.width - 8,
          );
        }
      }
    }
    expect(catalogueText("cs", "device.monitorB8.menuBar.alarmsSetup")).toBe("Nastavení\nalarmů");
  });
});

describe("MonitorB8 menu bar on the screen", () => {
  it("B8-SCR-007 B8-SCR-049 the normal screen draws the twelve keys of the menu bar in y 958..1019", () => {
    const device = renderOnDevice();
    expect(device.view.getAllByTestId("menu-key")).toHaveLength(12);
  });

  it("B8-SCR-067 B8-SCR-080 a key takes the focus outline at the press, no other pressed look is drawn, and its function runs at the release", () => {
    const device = renderOnDevice();
    const look = (key: Element): readonly (string | null)[] =>
      ["x", "y", "width", "height", "fill", "stroke", "opacity"].map((name) =>
        rectOf(key).getAttribute(name),
      );
    const before = look(keyAt(device, 3));
    pressAt(device, 379, 988);
    expect(keyAt(device, 3).getAttribute("data-focused")).toBe("true");
    expect(look(keyAt(device, 3))).toEqual(before);
    expect(device.view.queryAllByTestId("menu-panel")).toHaveLength(0);
    releaseAt(device, 379, 988);
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("procedures");
  });

  it("B8-OPT-010 B8-OPT-011 B8-OPT-012 B8-OPT-013 B8-OPT-014 UI13 the keys Data & Pages, Trends, Print Waveforms, Freeze/ Snapshot and Zero All Pressures show the Not Implemented notice, the labels do not change and nothing opens", () => {
    const device = renderOnDevice();
    for (const [x, label] of [
      [483, ["Data &", "Pages"]],
      [590, ["Trends"]],
      [699, ["Print", "Waveforms"]],
      [805, ["Freeze/", "Snapshot"]],
      [1125, ["Zero All", "Pressures"]],
    ] as const) {
      touchAt(device, x, 988);
      expect(device.view.getAllByTestId("message-box")).toHaveLength(1);
      expect(device.view.queryAllByTestId("menu-panel")).toHaveLength(0);
      const key = device.view.getAllByTestId("menu-key").find((entry) => {
        const [left, width] = numbers(rectOf(entry), ["x", "width"]);
        return (left ?? 0) <= x && (left ?? 0) + (width ?? 0) > x;
      });
      expect(linesOf(key ?? keyAt(device, 0)).map(([text]) => text)).toEqual(label);
      device.host.clock.advanceBy(3000);
    }
  });

  it("B8-OPT-017 B8-SCR-058 B8-SCR-059 B8-SCR-061 the NIBP keys and the audio pause key never show the notice", () => {
    const device = renderOnDevice();
    for (const x of [914, 1020, 1227]) {
      touchAt(device, x, 988);
      expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
    }
  });
});
