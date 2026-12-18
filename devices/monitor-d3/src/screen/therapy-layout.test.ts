import { describe, expect, it } from "vitest";

import { PACER_MODE_FOCUS, PACER_OUTPUT_FOCUS, PACER_RATE_FOCUS } from "../cursor/cursor-boxes.js";
import { entryOf } from "../lookup.js";
import {
  AED_ADVISED_BAR_HEIGHT,
  AED_ADVISED_BAR_TOP,
  AED_ADVISED_FIRST_TOP,
  AED_ADVISED_SECOND_TOP,
  AED_COUNTDOWN_TOP,
  AED_CPR_FIRST_TOP,
  AED_CPR_SECOND_TOP,
  AED_ENERGY_VALUE_TOP,
  AED_SHOCKS_VALUE_TOP,
  AED_SINGLE_TOP,
} from "./aed-layout.js";
import { boxOf, heightOf, widthOf } from "./layout.js";
import {
  CHARGED_FIRST_TOP,
  CHARGED_SECOND_TOP,
  CHARGE_BAR_HEIGHT,
  CHARGE_BAR_TOP,
  CHARGE_BAR_WIDTH,
  CHARGING_PROMPT_TOP,
  DELIVERED_FIRST_TOP,
  DELIVERED_SECOND_TOP,
  ENERGY_VALUE_TOP,
  IMPEDANCE_CIRCLE_DIAMETER,
  IMPEDANCE_CIRCLE_FIRST_X,
  IMPEDANCE_CIRCLE_PITCH,
  IMPEDANCE_HEIGHT,
  IMPEDANCE_LEFT,
  IMPEDANCE_RADIUS,
  IMPEDANCE_TOP,
  IMPEDANCE_VALUE_RIGHT_X,
  IMPEDANCE_VALUE_TOP,
  IMPEDANCE_WIDTH,
  INFO_LABEL_DROP,
  INFO_LABEL_X,
  INFO_VALUE_RIGHT_X,
  PADS_BOLT_CORNERS,
  PADS_BOLT_HEIGHT,
  PADS_BOLT_WIDTH,
  PADS_RING_RADIUS,
  PADS_RING_STROKE,
  PADS_TILE_HEIGHT,
  PADS_TILE_LEFT,
  PADS_TILE_RADIUS,
  PADS_TILE_TOP,
  PADS_TILE_WIDTH,
  PROMPT_CENTRE_X,
  READY_NOTICE_TOP,
  READY_NUMBER_TOP,
  READY_PROMPT_TOP,
  REFUSED_FIRST_TOP,
  REFUSED_PITCH,
  SHOCKS_VALUE_TOP,
  SINGLE_MESSAGE_TOP,
  SYNC_HEIGHT,
  SYNC_LEFT,
  SYNC_TEXT_TOP,
  SYNC_TOP,
  SYNC_WIDTH,
} from "./therapy-layout.js";
import { TYPE_CLASSES, drawnEmOf } from "./typography.js";
import {
  PACER_OUTPUT_VALUE_FIT_PX,
  PACER_OUTPUT_VALUE_RIGHT,
  PACER_RATE_VALUE_FIT_PX,
  PACER_RATE_VALUE_RIGHT,
  PACER_VALUE_CAP_TOP,
  THERAPY_MODE_CAP_OFFSET,
  THERAPY_MODE_CENTRE_X,
  THERAPY_PROMPT_SLOT_LEFT,
  THERAPY_PROMPT_SLOT_RIGHT,
  THERAPY_RIGHT_COLUMN_LEFT,
  WINDOW_EDGE_PX,
} from "./window-layout.js";

import type { Box } from "./layout.js";
import type { TypeClass } from "./typography.js";

/** The tops of the therapy window with and without the auxiliary row (D3-SCR-015, D3-SCR-017). */
const WINDOW_TOPS = [163, 259] as const;

/** The last row of the window above its 2 px edge, as an offset from its top (the window is 166 px high). */
const LAST_ROW = 166 - WINDOW_EDGE_PX - 1;

/** The box of a text from its cap top, its type class and its horizontal extent, as offsets from the window top. */
function textBox(capTop: number, typeClass: TypeClass, left: number, right: number): Box {
  return boxOf(left, capTop, right, capTop + entryOf(TYPE_CLASSES, typeClass).heightPx - 1);
}

/** Whether two boxes share a pixel. */
function overlap(a: Box, b: Box): boolean {
  return a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;
}

/** The slot of the prompt lines as a horizontal extent. */
const SLOT_LEFT = THERAPY_PROMPT_SLOT_LEFT;
const SLOT_RIGHT = THERAPY_PROMPT_SLOT_RIGHT;

/** The mode label `Manual` x 40..129 (the widest) at its cap top. */
const MODE_BOX = textBox(THERAPY_MODE_CAP_OFFSET, "therapyMode", 40, 129);
const PADS_TILE_BOX = boxOf(
  PADS_TILE_LEFT,
  PADS_TILE_TOP,
  PADS_TILE_LEFT + PADS_TILE_WIDTH - 1,
  PADS_TILE_TOP + PADS_TILE_HEIGHT - 1,
);
const IMPEDANCE_BOX = boxOf(
  IMPEDANCE_LEFT,
  IMPEDANCE_TOP,
  IMPEDANCE_LEFT + IMPEDANCE_WIDTH - 1,
  IMPEDANCE_TOP + IMPEDANCE_HEIGHT - 1,
);
const SYNC_BOX = boxOf(SYNC_LEFT, SYNC_TOP, SYNC_LEFT + SYNC_WIDTH - 1, SYNC_TOP + SYNC_HEIGHT - 1);

/** The labels (x 616..690, `Energy:` is about 70 px wide) and the values (up to 90 px) of the right column (D3-MAN-011). */
function infoBoxes(firstTop: number, secondTop: number): readonly Box[] {
  return [firstTop, secondTop].flatMap((top) => [
    textBox(top + INFO_LABEL_DROP, "therapyInfo", INFO_LABEL_X, INFO_LABEL_X + 74),
    textBox(top, "therapyInfoValue", INFO_VALUE_RIGHT_X - 90, INFO_VALUE_RIGHT_X - 1),
  ]);
}

/** The boxes of the texts and parts of each state of the windows (07, 06), as offsets from the window top. */
const STATES: readonly (readonly [string, readonly Box[]])[] = [
  [
    "D3-MAN-012 Manual ready with the indicator and the notice",
    [
      MODE_BOX,
      textBox(READY_PROMPT_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(READY_NUMBER_TOP, "energyLarge", SLOT_LEFT, SLOT_RIGHT),
      textBox(READY_NOTICE_TOP, "therapyInfo", SLOT_LEFT, SLOT_RIGHT),
      IMPEDANCE_BOX,
      ...infoBoxes(ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP),
    ],
  ],
  [
    "D3-MAN-027 Manual charging with sync",
    [
      MODE_BOX,
      textBox(CHARGING_PROMPT_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      boxOf(
        PROMPT_CENTRE_X - CHARGE_BAR_WIDTH / 2,
        CHARGE_BAR_TOP,
        PROMPT_CENTRE_X + CHARGE_BAR_WIDTH / 2 - 1,
        CHARGE_BAR_TOP + CHARGE_BAR_HEIGHT - 1,
      ),
      IMPEDANCE_BOX,
      SYNC_BOX,
      ...infoBoxes(ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP),
    ],
  ],
  [
    "D3-MAN-034 Manual charged with sync",
    [
      MODE_BOX,
      PADS_TILE_BOX,
      textBox(CHARGED_FIRST_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(CHARGED_SECOND_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      IMPEDANCE_BOX,
      SYNC_BOX,
      ...infoBoxes(ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP),
    ],
  ],
  [
    "D3-MAN-044 Shock Delivered",
    [
      MODE_BOX,
      textBox(DELIVERED_FIRST_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(DELIVERED_SECOND_TOP, "therapyInfo", SLOT_LEFT, SLOT_RIGHT),
      IMPEDANCE_BOX,
      ...infoBoxes(ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP),
    ],
  ],
  [
    "D3-MAN-045 refusal on two lines",
    [
      MODE_BOX,
      textBox(REFUSED_FIRST_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(REFUSED_FIRST_TOP + REFUSED_PITCH, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      IMPEDANCE_BOX,
      ...infoBoxes(ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP),
    ],
  ],
  [
    "D3-AED-014 AED single line",
    [
      MODE_BOX,
      textBox(AED_SINGLE_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      IMPEDANCE_BOX,
      ...infoBoxes(AED_SHOCKS_VALUE_TOP, AED_ENERGY_VALUE_TOP),
    ],
  ],
  [
    "D3-AED-017 AED shock advised with the outlined bar",
    [
      MODE_BOX,
      textBox(AED_ADVISED_FIRST_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(AED_ADVISED_SECOND_TOP, "therapySubPrompt", SLOT_LEFT, SLOT_RIGHT),
      boxOf(
        PROMPT_CENTRE_X - CHARGE_BAR_WIDTH / 2 - 1,
        AED_ADVISED_BAR_TOP - 1,
        PROMPT_CENTRE_X + CHARGE_BAR_WIDTH / 2,
        AED_ADVISED_BAR_TOP + AED_ADVISED_BAR_HEIGHT,
      ),
      IMPEDANCE_BOX,
      ...infoBoxes(AED_SHOCKS_VALUE_TOP, AED_ENERGY_VALUE_TOP),
    ],
  ],
  [
    "D3-AED-018 AED CPR with the countdown",
    [
      MODE_BOX,
      textBox(AED_CPR_FIRST_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(AED_CPR_SECOND_TOP, "therapyPrompt", SLOT_LEFT, SLOT_RIGHT),
      textBox(AED_COUNTDOWN_TOP, "cprCountdown", SLOT_LEFT, SLOT_RIGHT),
      IMPEDANCE_BOX,
      ...infoBoxes(AED_SHOCKS_VALUE_TOP, AED_ENERGY_VALUE_TOP),
    ],
  ],
];

describe("MonitorD3 therapy window geometry", () => {
  it("D3-MAN-050 the indicator box is 180 x 40 at x 614, window top + 6, radius 5, with 34 px circles at x 619, 657 and 695 centred at + 26 and the value right-aligned at x 780 with its cap top at + 17", () => {
    expect([IMPEDANCE_LEFT, IMPEDANCE_TOP, IMPEDANCE_WIDTH, IMPEDANCE_HEIGHT]).toEqual([
      614, 6, 180, 40,
    ]);
    expect(IMPEDANCE_RADIUS).toBe(5);
    expect(IMPEDANCE_CIRCLE_DIAMETER).toBe(34);
    expect(
      [0, 1, 2].map((index) => IMPEDANCE_CIRCLE_FIRST_X + index * IMPEDANCE_CIRCLE_PITCH),
    ).toEqual([619, 657, 695]);
    expect(IMPEDANCE_TOP + IMPEDANCE_HEIGHT / 2).toBe(26);
    // The circles lie inside the box with 5 px at the left and the value is right of the last one.
    expect(IMPEDANCE_CIRCLE_FIRST_X - IMPEDANCE_LEFT).toBe(5);
    expect(
      IMPEDANCE_CIRCLE_FIRST_X + 2 * IMPEDANCE_CIRCLE_PITCH + IMPEDANCE_CIRCLE_DIAMETER,
    ).toBeLessThan(IMPEDANCE_VALUE_RIGHT_X - 20);
    expect(IMPEDANCE_VALUE_RIGHT_X).toBe(780);
    // The cap top is 11 px below the box top: the 18 px capitals are centred in the 40 px box.
    expect(IMPEDANCE_VALUE_TOP).toBe(17);
    expect(IMPEDANCE_VALUE_TOP - IMPEDANCE_TOP).toBe(11);
    expect(IMPEDANCE_TOP + IMPEDANCE_HEIGHT - (IMPEDANCE_VALUE_TOP + 18)).toBe(11);
  });

  it("D3-MAN-012 Select Energy: (J) has its cap top at window top + 15, the energy number at + 59 and the notice line at + 134", () => {
    expect([READY_PROMPT_TOP, READY_NUMBER_TOP, READY_NOTICE_TOP]).toEqual([15, 59, 134]);
    expect(READY_NUMBER_TOP + entryOf(TYPE_CLASSES, "energyLarge").heightPx).toBeLessThan(
      READY_NOTICE_TOP,
    );
  });

  it("D3-MAN-027 the charging line has its cap top at + 24 and the bar is 400 x 25 px at + 95, x 195 to 594, centred on the prompt slot", () => {
    expect(CHARGING_PROMPT_TOP).toBe(24);
    expect([CHARGE_BAR_TOP, CHARGE_BAR_WIDTH, CHARGE_BAR_HEIGHT]).toEqual([95, 400, 25]);
    expect(PROMPT_CENTRE_X - CHARGE_BAR_WIDTH / 2).toBe(195);
    expect(PROMPT_CENTRE_X + CHARGE_BAR_WIDTH / 2 - 1).toBe(594);
    // The bar may leave the slot by 5 px on each side (the slots are not drawn).
    expect(SLOT_LEFT - (PROMPT_CENTRE_X - CHARGE_BAR_WIDTH / 2)).toBe(5);
    expect(PROMPT_CENTRE_X + CHARGE_BAR_WIDTH / 2 - 1 - SLOT_RIGHT).toBe(5);
    expect(PROMPT_CENTRE_X).toBe((SLOT_LEFT + SLOT_RIGHT + 1) / 2);
  });

  it("D3-MAN-034 the charged lines have their cap tops at + 26 and + 77 (pitch 51)", () => {
    expect([CHARGED_FIRST_TOP, CHARGED_SECOND_TOP]).toEqual([26, 77]);
    expect(CHARGED_SECOND_TOP - CHARGED_FIRST_TOP).toBe(51);
  });

  it("D3-MAN-034 D3-AED-013 the pads tile is 130 x 68 at x 25, window top + 64, corners 5, the ring has the outer diameter 58 with a 4 px stroke centred at (90, + 98) and the bolt is 14 x 34", () => {
    expect([PADS_TILE_LEFT, PADS_TILE_TOP, PADS_TILE_WIDTH, PADS_TILE_HEIGHT]).toEqual([
      25, 64, 130, 68,
    ]);
    expect(PADS_TILE_RADIUS).toBe(5);
    expect((PADS_RING_RADIUS + PADS_RING_STROKE / 2) * 2).toBe(58);
    expect(PADS_TILE_LEFT + PADS_TILE_WIDTH / 2).toBe(90);
    expect(PADS_TILE_TOP + PADS_TILE_HEIGHT / 2).toBe(98);
    expect([PADS_BOLT_WIDTH, PADS_BOLT_HEIGHT]).toEqual([14, 34]);
    const xs = PADS_BOLT_CORNERS.map(([x]) => x);
    const ys = PADS_BOLT_CORNERS.map(([, y]) => y);
    expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]).toEqual([
      PADS_BOLT_WIDTH,
      PADS_BOLT_HEIGHT,
    ]);
    // The bolt is centred in the ring and the ring in the tile.
    expect([Math.max(...xs) + Math.min(...xs), Math.max(...ys) + Math.min(...ys)]).toEqual([0, 0]);
    expect(PADS_BOLT_HEIGHT / 2).toBeLessThan(PADS_RING_RADIUS - PADS_RING_STROKE / 2);
  });

  it("D3-MAN-041 Charge Removed has its cap top at + 26", () => {
    expect(SINGLE_MESSAGE_TOP).toBe(26);
  });

  it("D3-MAN-044 Shock Delivered has its cap top at + 24 and the delivered line at + 80", () => {
    expect([DELIVERED_FIRST_TOP, DELIVERED_SECOND_TOP]).toEqual([24, 80]);
  });

  it("D3-MAN-045 the refusal lines have their cap tops at + 26 and + 77 (pitch 51)", () => {
    expect([REFUSED_FIRST_TOP, REFUSED_PITCH]).toEqual([26, 51]);
    expect(REFUSED_FIRST_TOP).toBe(CHARGED_FIRST_TOP);
    expect(REFUSED_FIRST_TOP + REFUSED_PITCH).toBe(CHARGED_SECOND_TOP);
  });

  it("D3-SYN-004 the SYNC box is 145 x 38 at x 635, window top + 51 with its text centred on x 707.5 at the cap top + 61", () => {
    expect([SYNC_LEFT, SYNC_TOP, SYNC_WIDTH, SYNC_HEIGHT, SYNC_TEXT_TOP]).toEqual([
      635, 51, 145, 38, 61,
    ]);
    expect(SYNC_LEFT + SYNC_WIDTH / 2).toBe(707.5);
    // The 18 px capitals are centred in the box within 1 px.
    expect(Math.abs(SYNC_TEXT_TOP - SYNC_TOP - (SYNC_HEIGHT - 18) / 2)).toBeLessThanOrEqual(1);
    // The box is centred under the indicator within 4 px and does not touch it.
    const indicatorCentre = IMPEDANCE_LEFT + IMPEDANCE_WIDTH / 2;
    expect(Math.abs(SYNC_LEFT + SYNC_WIDTH / 2 - indicatorCentre)).toBeLessThanOrEqual(4);
    expect(SYNC_TOP).toBeGreaterThan(IMPEDANCE_TOP + IMPEDANCE_HEIGHT - 1);
  });

  it("D3-MAN-011 D3-AED-015 the values are at x 790 with their cap tops at + 100 and + 134, the labels at x 616 three px lower; the AED column has the reverse order at the same places", () => {
    expect([ENERGY_VALUE_TOP, SHOCKS_VALUE_TOP]).toEqual([100, 134]);
    expect([INFO_LABEL_X, INFO_VALUE_RIGHT_X, INFO_LABEL_DROP]).toEqual([616, 790, 3]);
    expect([AED_SHOCKS_VALUE_TOP, AED_ENERGY_VALUE_TOP]).toEqual([100, 134]);
  });

  it("D3-SCR-048 D3-MAN-010 D3-AED-012 the mode label is centred on x 86 with its cap top at + 10, the pads tile centre is within 4 px of it", () => {
    expect([THERAPY_MODE_CENTRE_X, THERAPY_MODE_CAP_OFFSET]).toEqual([86, 10]);
    expect(
      Math.abs(PADS_TILE_LEFT + PADS_TILE_WIDTH / 2 - THERAPY_MODE_CENTRE_X),
    ).toBeLessThanOrEqual(4);
  });

  it("D3-AED-014 the single AED line has its cap top at + 26", () => {
    expect(AED_SINGLE_TOP).toBe(26);
  });

  it("D3-AED-017 Shock Advised! has its cap top at + 17, Charging to <E> J at + 66 and the bar is 400 x 28 inside the outline box x 194..595, + 104..+133", () => {
    expect([AED_ADVISED_FIRST_TOP, AED_ADVISED_SECOND_TOP]).toEqual([17, 66]);
    expect([AED_ADVISED_BAR_TOP, AED_ADVISED_BAR_HEIGHT, CHARGE_BAR_WIDTH]).toEqual([105, 28, 400]);
    const outline = boxOf(
      PROMPT_CENTRE_X - CHARGE_BAR_WIDTH / 2 - 1,
      AED_ADVISED_BAR_TOP - 1,
      PROMPT_CENTRE_X + CHARGE_BAR_WIDTH / 2,
      AED_ADVISED_BAR_TOP + AED_ADVISED_BAR_HEIGHT,
    );
    expect(outline).toEqual({ left: 194, top: 104, right: 595, bottom: 133 });
    // The size includes the 1 px outline (OQ-2455).
    expect([widthOf(outline), heightOf(outline)]).toEqual([402, 30]);
  });

  it("D3-AED-018 the CPR lines have their cap tops at + 9 and + 51 and the countdown has its digit top at + 95", () => {
    expect([AED_CPR_FIRST_TOP, AED_CPR_SECOND_TOP, AED_COUNTDOWN_TOP]).toEqual([9, 51, 95]);
  });

  it("D3-PAC-019 the focus boxes are 89 x 62: pacerRate x 532..620, pacerOutput x 666..754, both y 351..412, pacerMode unchanged", () => {
    expect(PACER_RATE_FOCUS).toEqual({ left: 532, top: 351, right: 620, bottom: 412 });
    expect(PACER_OUTPUT_FOCUS).toEqual({ left: 666, top: 351, right: 754, bottom: 412 });
    expect(PACER_MODE_FOCUS).toEqual({ left: 31, top: 313, right: 232, bottom: 338 });
    for (const box of [PACER_RATE_FOCUS, PACER_OUTPUT_FOCUS]) {
      expect([widthOf(box), heightOf(box)]).toEqual([89, 62]);
    }
  });

  it("D3-PAC-019 OQ-2489 the output digits end at x 733 (ink about 730), the rate digits at x 597, and three narrowed digits stay inside their box", () => {
    expect([PACER_RATE_VALUE_RIGHT, PACER_OUTPUT_VALUE_RIGHT]).toEqual([597, 733]);
    // The ink of the last digit ends about 0.04 em before its advance: it ends at x 730 within 3 px.
    const bearing = 0.04 * drawnEmOf("pacerValue");
    expect(Math.abs(PACER_OUTPUT_VALUE_RIGHT - bearing - 730)).toBeLessThanOrEqual(3);
    // Three digits are 84 px wide at their natural width; they are narrowed to the fit width of the field.
    const natural = 3 * 0.461 * drawnEmOf("pacerValue");
    expect(natural).toBeGreaterThan(PACER_OUTPUT_VALUE_FIT_PX);
    for (const [right, fit, box] of [
      [PACER_RATE_VALUE_RIGHT, PACER_RATE_VALUE_FIT_PX, PACER_RATE_FOCUS],
      [PACER_OUTPUT_VALUE_RIGHT, PACER_OUTPUT_VALUE_FIT_PX, PACER_OUTPUT_FOCUS],
    ] as const) {
      expect(right).toBeLessThanOrEqual(box.right);
      expect(right - fit).toBeGreaterThanOrEqual(box.left);
      expect(right - fit - box.left).toBeLessThanOrEqual(3);
    }
    // Two digits keep their natural width and the digits lie between the box rows.
    expect(2 * 0.461 * drawnEmOf("pacerValue")).toBeLessThan(PACER_RATE_VALUE_FIT_PX);
    const height = entryOf(TYPE_CLASSES, "pacerValue").heightPx;
    expect(PACER_VALUE_CAP_TOP).toBeGreaterThanOrEqual(PACER_RATE_FOCUS.top);
    expect(PACER_VALUE_CAP_TOP + height - 1).toBeLessThanOrEqual(PACER_RATE_FOCUS.bottom);
  });

  it.each(WINDOW_TOPS)(
    "D3-SCR-048 D3-AED-014 every element of every state lies inside the window at the top %i: from + 0 to + 163 and inside x 0..799",
    (top) => {
      for (const [name, boxes] of STATES) {
        for (const box of boxes) {
          expect(box.top, name).toBeGreaterThanOrEqual(0);
          expect(top + box.bottom, name).toBeLessThanOrEqual(top + LAST_ROW);
          expect(box.left, name).toBeGreaterThanOrEqual(0);
          expect(box.right, name).toBeLessThanOrEqual(799);
        }
      }
      expect(top + LAST_ROW).toBe(top + 163);
    },
  );

  it.each(STATES)("D3-MAN-050 D3-SYN-004 %s: no two texts or parts overlap", (name, boxes) => {
    boxes.forEach((first, index) => {
      boxes.slice(index + 1).forEach((second) => {
        expect(
          overlap(first, second),
          `${name}: ${JSON.stringify(first)} ${JSON.stringify(second)}`,
        ).toBe(false);
      });
    });
  });

  it("D3-MAN-034 D3-AED-013 the pads tile and the mode label lie inside the mode slot x 0..199 and the right column starts at x 590", () => {
    expect(PADS_TILE_LEFT + PADS_TILE_WIDTH - 1).toBeLessThanOrEqual(199);
    expect(MODE_BOX.right).toBeLessThanOrEqual(199);
    expect(IMPEDANCE_LEFT).toBeGreaterThanOrEqual(THERAPY_RIGHT_COLUMN_LEFT);
    expect(SYNC_LEFT).toBeGreaterThanOrEqual(THERAPY_RIGHT_COLUMN_LEFT);
    expect(PROMPT_CENTRE_X + CHARGE_BAR_WIDTH / 2 - 1).toBeLessThan(IMPEDANCE_LEFT);
  });
});
