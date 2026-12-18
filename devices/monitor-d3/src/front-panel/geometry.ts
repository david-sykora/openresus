/**
 * Where the lit parts of the front face lie, in art units: the 1000 x 830 units of
 * `assets/device-front.svg` (D3-CTL-002). The overlay draws in the same units, so every part sits
 * exactly over the element it lights (D3-CTL-006). The numbers are those of the art file.
 */

/** The size of the art in units; the overlay has the same view box. */
export const ART_SIZE = { width: 1000, height: 830 } as const;

/** A rectangle with rounded corners, in art units. */
export interface RoundedRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
}

/** A filled circle, in art units. */
export interface Disc {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
}

/** The outline of the alarm lamp lens (D3-CTL-070): flush with the housing top, square top corners, bottom corners r 6; the art and the tint use it. */
export const LAMP_LENS_PATH = "M428 0L572 0L572 23Q572 29 566 29L434 29Q428 29 428 23Z";

/** The bars under the glyphs of `ledAc` and `ledBattery`. */
export interface StatusBars {
  readonly ledAc: RoundedRect;
  readonly ledBattery: RoundedRect;
}

/** The green or amber bar under the glyph of `ledAc` and `ledBattery` (D3-CTL-071); the glyphs lie at y 477 to 491. */
export const STATUS_BARS: StatusBars = {
  ledAc: { x: 148, y: 494, width: 20, height: 4, radius: 2 },
  ledBattery: { x: 189, y: 494, width: 24, height: 4, radius: 2 },
};

/** The cross of `ledService` (D3-CTL-071), the line drawing of the art. */
export const SERVICE_CROSS_PATH = "M231 477L245 491M245 477L231 491";

/** The tick of `ledOk` (D3-CTL-071), the line drawing of the art. */
export const OK_TICK_PATH = "M271 484L277 490L288 478";

/** The stroke width of a lit line glyph: a little wider than the grey glyph of the art (2.5) so that it covers it. */
export const LIT_GLYPH_STROKE = 3.4;

/** The four keys whose symbols are backlit (D3-CTL-075). */
export type BacklitKeyId = "nibp" | "alarmPause" | "event" | "menu";

/** One key of the key row: its pill cap, the width of its rim (0 for none), the line drawing of its symbol and the stroke width the art uses for it. */
export interface KeyArt {
  readonly id: BacklitKeyId;
  readonly cap: RoundedRect;
  readonly rimWidth: number;
  readonly symbol: string;
  readonly symbolWidth: number;
}

/** The caps and symbols of the key row (the art: `key-nibp`, `glyph-nibp` and so on); the pills are 70 x 34 with the radius 17 (D3-CTL-015). */
export const KEY_ROW: readonly KeyArt[] = [
  {
    id: "nibp",
    cap: { x: 133, y: 569, width: 70, height: 34, radius: 17 },
    rimWidth: 0,
    symbol:
      "M149.5 578.5L173.5 578.5L173.5 593.5L149.5 593.5ZM154.5 578.5L154.5 593.5M173.5 586L178.5 586M178.5 583.5L186.5 583.5L186.5 588.5L178.5 588.5Z",
    symbolWidth: 2.2,
  },
  {
    id: "alarmPause",
    cap: { x: 235, y: 569, width: 70, height: 34, radius: 17 },
    rimWidth: 2,
    symbol:
      "M270 573L284.5 599L255.5 599ZM265.5 594Q265.5 587 270 587Q274.5 587 274.5 594L276.5 596L263.5 596ZM261.5 583L278.5 598",
    symbolWidth: 1.8,
  },
  {
    id: "event",
    cap: { x: 335, y: 569, width: 70, height: 34, radius: 17 },
    rimWidth: 0,
    symbol: "M354.5 586L380.5 586M374.5 579.5L380.5 586L374.5 592.5M384.5 577.5L384.5 594.5",
    symbolWidth: 2.6,
  },
  {
    id: "menu",
    cap: { x: 436, y: 569, width: 70, height: 34, radius: 17 },
    rimWidth: 0,
    symbol: "M461 579L481 579L481 593L461 593ZM461 583.5L481 583.5",
    symbolWidth: 2.4,
  },
];

/** The Shock key (D3-CTL-073): its face, the width of its edge, the lit ring just outside the white ring of the art and the bolt on it; the face is centred on the `shock` element (D3-CTL-010). */
export const SHOCK_KEY = {
  cap: { cx: 854, cy: 574, radius: 37 } satisfies Disc,
  edgeWidth: 2,
  ringRadius: 48,
  ringWidth: 4,
  symbol: "M856.93 556L846.5 576.57L853.02 576.57L850.41 592L861.5 569.71L854.33 569.71Z",
} as const;

/** The bar of the mode knob cap, a rounded rectangle across the whole cap (D3-CTL-006). */
export interface KnobBar {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
}

/** The mode knob (D3-CTL-006): the cap, the bar and the dot; the centre is that of the `modeKnob` element (D3-CTL-010). */
export const MODE_KNOB = {
  centre: { x: 810, y: 185 },
  cap: { cx: 810, cy: 185, radius: 59 } satisfies Disc,
  capEdgeWidth: 2,
  bar: { x: 799, y: 128, width: 22, height: 114, radius: 11 } satisfies KnobBar,
  dot: { cx: 810, cy: 139, radius: 4 } satisfies Disc,
} as const;
