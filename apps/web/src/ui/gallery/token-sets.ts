/** The colour tokens of one theme, name to value. */
export type ColourSet = ReadonlyMap<string, string>;

/** Both colour sets of `tokens.css`. */
export interface TokenSets {
  readonly dark: ColourSet;
  readonly light: ColourSet;
}

/** The colour tokens the gallery shows as swatches, in display order. */
export const SWATCH_TOKENS: readonly string[] = [
  "--color-bg",
  "--color-surface",
  "--color-raised",
  "--color-line",
  "--color-border",
  "--color-text",
  "--color-muted",
  "--color-accent",
  "--color-accent-tint",
  "--color-selected-bg",
  "--color-selected-text",
  "--color-ok",
  "--color-ok-tint",
  "--color-warn",
  "--color-warn-tint",
  "--color-danger",
  "--color-danger-tint",
  "--color-vital-hr",
  "--color-vital-spo2",
  "--color-vital-co2",
  "--color-paper",
  "--color-ink",
  "--color-on-ink",
  "--color-ink-muted",
  "--color-hairline",
  "--color-field-border",
  "--color-error",
  "--color-disabled-surface",
];

const COLOUR_DECLARATION = /^\s*(--color-[\w-]+):\s*(#[\da-f]{3,8})\s*;/iu;

/** The colour declarations of the first rule that starts with `selector`. */
function colourBlock(css: string, selector: string): ColourSet {
  const start = css.indexOf(`${selector} {`);
  const end = css.indexOf("\n}", start);
  const values = new Map<string, string>();
  if (start < 0 || end < 0) {
    return values;
  }
  for (const line of css.slice(start, end).split("\n")) {
    const match = COLOUR_DECLARATION.exec(line);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      values.set(match[1], match[2]);
    }
  }
  return values;
}

/**
 * Reads the dark set (`:root`) and the light set (`:root[data-theme="light"]`) from the text of
 * `tokens.css`. A light token that the light set does not redefine keeps its dark value.
 *
 * @param css - The text of `tokens.css`.
 */
export function parseTokenSets(css: string): TokenSets {
  const dark = colourBlock(css, ":root");
  const light = new Map([...dark, ...colourBlock(css, ':root[data-theme="light"]')]);
  return { dark, light };
}
