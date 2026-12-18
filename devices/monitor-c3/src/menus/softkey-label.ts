import type { TranslationKey } from "@openresus/i18n";

/** A softkey without a function: no label, no effect (C3-CTL-031). */
export interface BlankSoftkeyLabel {
  readonly kind: "blank";
}

/**
 * The speaker symbol after the text of `QRS/PT` for the applied volume: crossed speaker `Off`,
 * plain speaker `4`, one wave `6`, two waves `8`, three waves `10` (C3-ECG-023).
 */
export type SpeakerLevel = "crossed" | "plain" | "oneWave" | "twoWaves" | "threeWaves";

/** A softkey labelled with a catalogue text (`OK`, `Cancel`, `Yes`, `No`, the labels of the areas). */
export interface TextSoftkeyLabel {
  readonly kind: "text";
  readonly textKey: TranslationKey;
  /** A speaker symbol follows the text (C3-SCR-042, C3-ECG-023). */
  readonly speaker?: SpeakerLevel;
  /** A greyed label has no effect and is drawn in the greyed text colour (C3-SCR-042). */
  readonly greyed?: boolean;
  /** The label is drawn inverted, in a box: `Auto` while the interval mode is selected (C3-NBP-004). */
  readonly inverted?: boolean;
  /** The label is a filled tab in the pacer panel: `Intens.`, `Freq.` and `Continue pacing` (C3-PAC-015). */
  readonly tab?: boolean;
}

/** A softkey labelled with a symbol that is not translated: a digit of the code entry, `➔` or `⬅`. */
export interface SymbolSoftkeyLabel {
  readonly kind: "symbol";
  readonly symbol: string;
}

/** What one softkey shows above it. */
export type SoftkeyLabel = BlankSoftkeyLabel | TextSoftkeyLabel | SymbolSoftkeyLabel;

/** The label of a softkey without a function. */
export const BLANK_LABEL: BlankSoftkeyLabel = { kind: "blank" };

/** The seven blank labels of a line that no area has filled (C3-SCR-040). */
export const BLANK_LINE: readonly SoftkeyLabel[] = [
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
];
