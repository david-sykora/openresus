/** One sRGB channel of a colour, 0 to 255. */
export interface RgbChannel {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
}

/** A pair of colours whose contrast the foundation checks. */
export interface ContrastPair {
  readonly name: string;
  readonly foreground: string;
  readonly background: string;
  /** Minimum contrast ratio: 4.5 for text, 3 for non-text boundaries. */
  readonly minimum: number;
}

const TEXT_MINIMUM = 4.5;
const BORDER_MINIMUM = 3;

const BACKGROUNDS = [
  ["bg", "#111417"],
  ["surface", "#1b2025"],
  ["raised", "#262c33"],
] as const;

const FOREGROUNDS = [
  ["text", "#f1f3f5"],
  ["muted", "#aab2bb"],
  ["danger", "#ff8a80"],
  ["warn", "#ffcc66"],
  ["ok", "#7ad9a0"],
  ["focus", "#ffd166"],
] as const;

/** Vital parameter colours on the surface and on their own badge tint (VT-01). */
const VITAL_PAIRS = [
  ["vital hr on surface", "#74c62c", "#1b2025"],
  ["vital hr on its tint", "#74c62c", "#2b3e26"],
  ["vital spo2 on surface", "#95c0e8", "#1b2025"],
  ["vital spo2 on its tint", "#95c0e8", "#313d48"],
  ["vital co2 on surface", "#f69b39", "#1b2025"],
  ["vital co2 on its tint", "#f69b39", "#423629"],
] as const;

/**
 * The required pairs: text colours on the three backgrounds at 4.5:1,
 * the border at 3:1, selected text on the selected background at 4.5:1 (DS-02),
 * and the vital parameter colours on the surface and on their tint at 4.5:1. A disabled primary
 * button is muted on raised.
 */
export function requiredContrastPairs(): readonly ContrastPair[] {
  const textPairs = FOREGROUNDS.flatMap(([name, foreground]) =>
    BACKGROUNDS.map(([backgroundName, background]): ContrastPair => ({
      name: `${name} on ${backgroundName}`,
      foreground,
      background,
      minimum: TEXT_MINIMUM,
    })),
  );
  const borderPairs = BACKGROUNDS.map(([backgroundName, background]): ContrastPair => ({
    name: `border on ${backgroundName}`,
    foreground: "#76808b",
    background,
    minimum: BORDER_MINIMUM,
  }));
  return [
    ...textPairs,
    ...borderPairs,
    {
      name: "selected text on selected background",
      foreground: "#c9d7ff",
      background: "#263252",
      minimum: TEXT_MINIMUM,
    },
    ...VITAL_PAIRS.map(([name, foreground, background]): ContrastPair => ({
      name,
      foreground,
      background,
      minimum: TEXT_MINIMUM,
    })),
  ];
}

function linearChannel(channel: number): number {
  const unit = channel / 255;
  return unit <= 0.040_45 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

function parseHex(hex: string): RgbChannel {
  const match = /^#([\da-f]{6})$/iu.exec(hex);
  if (match === null) {
    throw new Error(`Expected a 6-digit hex colour, received ${hex}`);
  }
  const digits = match[1] ?? "";
  return {
    red: Number.parseInt(digits.slice(0, 2), 16),
    green: Number.parseInt(digits.slice(2, 4), 16),
    blue: Number.parseInt(digits.slice(4, 6), 16),
  };
}

/** Relative luminance of a `#rrggbb` colour, WCAG 2.2. */
export function relativeLuminance(hex: string): number {
  const { red, green, blue } = parseHex(hex);
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

/**
 * WCAG 2.2 contrast ratio of two `#rrggbb` colours, from 1 to 21.
 *
 * @param foreground - First colour.
 * @param background - Second colour. Order does not matter.
 */
export function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}
