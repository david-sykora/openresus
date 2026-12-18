import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { AlarmStatusSymbol } from "./AlarmStatusSymbol.js";
import {
  ALARM_SYMBOL,
  BATTERY_BODY,
  BATTERY_TERMINAL,
  PACED_SYMBOL,
  TOP_SEPARATOR,
  heightOf,
  widthOf,
} from "./layout.js";
import {
  FULL,
  HIGH,
  boxOfRect,
  byTestId,
  allByTestId,
  outerBoxOfStroked,
} from "./screen.test-support.js";
import { BatterySymbol, HeartSymbol, PacedSymbol, segmentCountOf } from "./Symbols.js";
import { TopRow } from "./TopRow.js";

import type { AlarmStatusKind } from "../alarm/alarm-areas.js";
import type { BatterySymbol as BatteryState } from "../power/battery.js";
import type { PaletteColours } from "./palette.js";
import type { TopRowView } from "./screen-views.js";

afterEach(cleanup);

/** The top row of a monitor that has measured nothing: no alarm, a full battery. */
const BASE: TopRowView = {
  category: "Adu",
  paced: false,
  dateTime: "2020-08-14 16:08:45",
  alarmSymbol: undefined,
  phys: undefined,
  tech: undefined,
  battery: "level5",
};

function renderTopRow(view: Partial<TopRowView> = {}, colours: PaletteColours = FULL): HTMLElement {
  return render(() => (
    <svg>
      <TopRow view={{ ...BASE, ...view }} colours={colours} />
    </svg>
  )).container;
}

describe("MonitorD3 top row", () => {
  it("D3-SCR-007 the 2 px separator at y 45..46 across the full width, in the separator token, in every palette", () => {
    for (const colours of [FULL, HIGH]) {
      const root = renderTopRow({}, colours);
      const separator = byTestId(root, "top-separator");
      expect(boxOfRect(separator)).toEqual(TOP_SEPARATOR);
      expect(separator.getAttribute("fill")).toBe(colours.separator);
    }
  });

  it.each([
    ["Adu", "Adu"],
    ["Ped", "Ped"],
  ])(
    "D3-SCR-021 the category %s is plain text centred on x 37 with its cap at y 6..17 in the text token and the class topLabel, and no outline",
    (category, text) => {
      const root = renderTopRow({ category });
      const element = byTestId(root, "category");
      expect(element.textContent).toBe(text);
      expect(element.getAttribute("x")).toBe("37");
      expect(element.getAttribute("text-anchor")).toBe("middle");
      expect(element.getAttribute("y")).toBe("18");
      expect(element.getAttribute("fill")).toBe(FULL.text);
      expect(element.getAttribute("data-type")).toBe("topLabel");
      expect(element.parentElement?.querySelector("[data-testid='category-outline']")).toBeNull();
    },
  );

  it("D3-SCR-022 the paced symbol x 82..101, y 2..19 with a red heart is drawn with Paced Yes and absent with Paced No", () => {
    const yes = renderTopRow({ paced: true });
    const can = byTestId(yes, "paced-can");
    expect(outerBoxOfStroked(can)).toEqual(PACED_SYMBOL);
    expect([widthOf(PACED_SYMBOL), heightOf(PACED_SYMBOL)]).toEqual([20, 18]);
    expect(byTestId(yes, "paced-heart").getAttribute("fill")).toBe(FULL.heart);
    expect(byTestId(yes, "paced-can").getAttribute("stroke")).toBe(FULL.text);
    cleanup();
    expect(allByTestId(renderTopRow({ paced: false }), "paced-symbol")).toHaveLength(0);
  });

  it.each([
    ["2020-08-14 16:08:45"],
    ["14-08-2020 16:08:45"],
    ["08-14-2020 16:08:45"],
    ["2020-12-31 23:59:59"],
    ["2021-01-01 00:00:00"],
  ])(
    "D3-SCR-023 the date and time %s is one line left at x 3 with its digits at y 27..40 in the text token and the class dateTime",
    (dateTime) => {
      const element = byTestId(renderTopRow({ dateTime }), "date-time");
      expect(element.textContent).toBe(dateTime);
      expect(element.getAttribute("x")).toBe("3");
      expect(element.getAttribute("text-anchor")).toBe("start");
      expect(element.getAttribute("y")).toBe("41");
      expect(element.getAttribute("fill")).toBe(FULL.text);
      expect(element.getAttribute("data-type")).toBe("dateTime");
    },
  );

  it("D3-SCR-029 nothing else is drawn in the top row: no network symbol, patient name, bed number, recorder or charging symbol; with nothing to show the texts are the category and the date and time only", () => {
    const root = renderTopRow();
    expect([...root.querySelectorAll("text")].map((text) => text.textContent)).toEqual([
      "Adu",
      "2020-08-14 16:08:45",
    ]);
    expect(allByTestId(root, "alarm-status-symbol")).toHaveLength(0);
    expect(allByTestId(root, "phys-alarm-area")).toHaveLength(0);
    expect(allByTestId(root, "tech-alarm-area")).toHaveLength(0);
  });
});

describe("MonitorD3 alarm status symbol", () => {
  it.each(["alarmOff", "alarmPause", "audioOff", "alarmReset"] as const)(
    "D3-SCR-024 OQ-2480 the %s symbol is a 34 x 34 square at x 235..268, y 6..39 with corners of 4 px in alarmSymbolFill and a white line glyph of its own drawing in alarmSymbolGlyph",
    (kind: AlarmStatusKind) => {
      const root = render(() => (
        <svg>
          <AlarmStatusSymbol kind={kind} colours={FULL} />
        </svg>
      )).container;
      const fill = byTestId(root, "alarm-status-fill");
      expect(boxOfRect(fill)).toEqual(ALARM_SYMBOL);
      expect(fill.getAttribute("rx")).toBe("4");
      expect(fill.getAttribute("fill")).toBe(FULL.alarmSymbolFill);
      expect(byTestId(root, "alarm-status-symbol").getAttribute("data-symbol")).toBe(kind);
      const glyphs = [...root.querySelectorAll("path")];
      expect(glyphs.length).toBeGreaterThanOrEqual(2);
      for (const glyph of glyphs) {
        expect(glyph.getAttribute("stroke")).toBe(FULL.alarmSymbolGlyph);
      }
    },
  );

  it("D3-SCR-024 OQ-2480 the four glyphs differ: alarm pause is the only one with sound arcs and a dashed diagonal, audio off and alarm off differ by the bell", () => {
    const kinds = ["alarmOff", "alarmPause", "audioOff", "alarmReset"] as const;
    const drawings = kinds.map((kind) => {
      const root = render(() => (
        <svg>
          <AlarmStatusSymbol kind={kind} colours={FULL} />
        </svg>
      )).container;
      const paths = [...root.querySelectorAll("path")].map((path) => path.getAttribute("d"));
      const dashed = [...root.querySelectorAll("path[stroke-dasharray]")].length;
      cleanup();
      return { paths: paths.join("|"), dashed };
    });
    expect(new Set(drawings.map((drawing) => drawing.paths)).size).toBe(4);
    expect(drawings.map((drawing) => drawing.dashed)).toEqual([0, 1, 0, 0]);
  });

  it("D3-SCR-087 the alarm status symbol keeps its full-colour tokens in high contrast", () => {
    const root = render(() => (
      <svg>
        <AlarmStatusSymbol kind="alarmOff" colours={HIGH} />
      </svg>
    )).container;
    expect(byTestId(root, "alarm-status-fill").getAttribute("fill")).toBe("#E8001A");
  });
});

describe("MonitorD3 battery symbol", () => {
  const LEVELS: readonly (readonly [BatteryState, number])[] = [
    ["empty", 0],
    ["level1", 1],
    ["level2", 2],
    ["level3", 3],
    ["level4", 4],
    ["level5", 5],
    ["absent", 0],
  ];

  it.each(LEVELS)(
    "D3-SCR-028 D3-PWR-043 the battery symbol %s has the outline of the body x 747..792, y 13..32, the terminal x 793..797, y 18..27 and %s segments",
    (symbol, count) => {
      const root = render(() => (
        <svg>
          <BatterySymbol symbol={symbol} colours={FULL} />
        </svg>
      )).container;
      const body = byTestId(root, "battery-body");
      expect(outerBoxOfStroked(body)).toEqual(BATTERY_BODY);
      expect(body.getAttribute("stroke-width")).toBe("2");
      expect(body.getAttribute("stroke")).toBe(FULL.batteryOutline);
      expect(boxOfRect(byTestId(root, "battery-terminal"))).toEqual(BATTERY_TERMINAL);
      const segments = allByTestId(root, "battery-segment");
      expect(segments).toHaveLength(count);
      segments.forEach((segment, index) => {
        expect(boxOfRect(segment)).toEqual({
          left: 751 + index * 8,
          top: 17,
          right: 756 + index * 8,
          bottom: 28,
        });
        expect(segment.getAttribute("fill")).toBe(FULL.batteryFill);
      });
      expect(allByTestId(root, "battery-diagonal")).toHaveLength(symbol === "absent" ? 2 : 0);
    },
  );

  it("D3-SCR-028 the fifth segment ends at x 788 and the segments leave a gap of 2 px", () => {
    const root = render(() => (
      <svg>
        <BatterySymbol symbol="level5" colours={FULL} />
      </svg>
    )).container;
    const segments = allByTestId(root, "battery-segment").map(boxOfRect);
    expect(segments.at(-1)?.right).toBe(788);
    expect(
      segments
        .map((segment, index) => (segments[index + 1]?.left ?? 0) - segment.right - 1)
        .slice(0, 4),
    ).toEqual([2, 2, 2, 2]);
  });

  it("D3-SCR-028 absent draws both diagonals of the body in batteryOutline", () => {
    const root = render(() => (
      <svg>
        <BatterySymbol symbol="absent" colours={FULL} />
      </svg>
    )).container;
    const diagonals = allByTestId(root, "battery-diagonal");
    expect(diagonals.map((line) => line.getAttribute("stroke"))).toEqual([
      FULL.batteryOutline,
      FULL.batteryOutline,
    ]);
    expect(
      diagonals.map((line) => [
        line.getAttribute("x1"),
        line.getAttribute("y1"),
        line.getAttribute("x2"),
        line.getAttribute("y2"),
      ]),
    ).toEqual([
      ["747", "13", "793", "33"],
      ["747", "33", "793", "13"],
    ]);
  });

  it("D3-SCR-087 the battery outline and the segments are black in high contrast", () => {
    const root = render(() => (
      <svg>
        <BatterySymbol symbol="level3" colours={HIGH} />
      </svg>
    )).container;
    expect(byTestId(root, "battery-body").getAttribute("stroke")).toBe("#000000");
    expect(
      allByTestId(root, "battery-segment").map((segment) => segment.getAttribute("fill")),
    ).toEqual(["#000000", "#000000", "#000000"]);
  });

  it("D3-PWR-043 the symbol states of the machine map to 0 to 5 segments", () => {
    expect(LEVELS.map(([symbol]) => segmentCountOf(symbol))).toEqual([0, 1, 2, 3, 4, 5, 0]);
  });
});

describe("MonitorD3 heart and paced symbols", () => {
  it("D3-SCR-045 the heart is a filled path in the heart token at the given corner", () => {
    const root = render(() => (
      <svg>
        <HeartSymbol x={699} y={71} colours={FULL} />
      </svg>
    )).container;
    const heart = byTestId(root, "heart");
    expect(heart.getAttribute("transform")).toBe("translate(699 71)");
    expect(heart.getAttribute("fill")).toBe(FULL.heart);
  });

  it("D3-SCR-022 D3-SCR-087 the paced can is outlined in the text token: black in high contrast", () => {
    const root = render(() => (
      <svg>
        <PacedSymbol colours={HIGH} />
      </svg>
    )).container;
    expect(byTestId(root, "paced-can").getAttribute("stroke")).toBe("#000000");
  });
});
