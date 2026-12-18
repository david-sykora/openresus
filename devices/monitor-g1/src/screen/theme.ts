import type { JSX } from "solid-js";

/**
 * The names of the colour tokens (G1-SCR-002 to G1-SCR-008):
 *
 * - neutral: `bg` (stage and page), `card` (vital cards), `line` (card border, cuff bar track),
 *   `chipLine` (border of a lead button that is not pressed), `well` (wells, a lead button that is
 *   not pressed), `text`, `muted`, `onAccent` (text on a filled accent);
 * - vitals: `ecg`, `spo2`, `co2`, `nibp`;
 * - SYNC: `sync` (outline, text and fill of the toggle, the sync markers);
 * - defibrillation: `defi` (title, energy value, stepper glyphs, charge button and bar), `defiCard`
 *   (block, stepper and charge button fill), `defiLine` (block and stepper border), `defiMuted`
 *   (the label `Energy`), `defiSoft` (the status line);
 * - shock: `shock` (fill), `shockFg` (text), `glow` (the colour of the armed pulse);
 * - pacing: `pace`, `paceCard`, `paceLine`, `paceMuted` (the labels of the wells);
 * - `focus` (the focus ring).
 */
export type TokenName =
  | "bg"
  | "card"
  | "line"
  | "chipLine"
  | "well"
  | "text"
  | "muted"
  | "onAccent"
  | "ecg"
  | "spo2"
  | "co2"
  | "nibp"
  | "sync"
  | "defi"
  | "defiCard"
  | "defiLine"
  | "defiMuted"
  | "defiSoft"
  | "shock"
  | "shockFg"
  | "glow"
  | "pace"
  | "paceCard"
  | "paceLine"
  | "paceMuted"
  | "focus";

/**
 * The colours of the screen (UI-05, G1-SCR-001): the one place for every colour of the device, the
 * tokens of the theme `led` (light, crimson and petrol). MonitorG1 has exactly one theme: no
 * high-contrast mode, no dark mode and no setting (OQ-2510), so there is one palette and no mode
 * to select. Components and the style sheet use the tokens, never a colour literal.
 */
export type ScreenTheme = Readonly<Record<TokenName, string>>;

/** The theme `led` (G1-SCR-001 to G1-SCR-008). */
export const SCREEN_THEME: ScreenTheme = {
  bg: "#f1f5f9",
  card: "#ffffff",
  line: "#dbe3ec",
  chipLine: "#cbd5e1",
  well: "#ffffff",
  text: "#0b1220",
  muted: "#4b5868",
  onAccent: "#ffffff",
  ecg: "#047857",
  spo2: "#1d4ed8",
  co2: "#a16207",
  nibp: "#0b1220",
  sync: "#0b1220",
  defi: "#be123c",
  defiCard: "#fff1f2",
  defiLine: "#fda4af",
  defiMuted: "#9f1239",
  defiSoft: "#881337",
  shock: "#e11d48",
  shockFg: "#ffffff",
  glow: "rgba(225, 29, 72, 0.6)",
  pace: "#0e7490",
  paceCard: "#ecfeff",
  paceLine: "#a5f3fc",
  paceMuted: "#155e75",
  focus: "#3b82f6",
};

/** Prefix of the custom properties that carry the tokens to the style sheet. */
const VARIABLE_PREFIX = "--g1-";

/** The custom property of a token: `defiCard` is `--g1-defi-card`. */
export function variableOf(token: string): string {
  return `${VARIABLE_PREFIX}${token.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;
}

/**
 * The tokens as custom properties for the root element of the screen, so the style sheet reads
 * every colour through `var(--g1-...)` and holds no colour of its own (UI-05).
 *
 * @param theme - The tokens.
 * @returns The style that defines one custom property for each token.
 */
export function themeStyle(theme: ScreenTheme): JSX.CSSProperties {
  const style: Record<string, string> = {};
  for (const [token, colour] of Object.entries(theme)) {
    style[variableOf(token)] = colour;
  }
  return style;
}
