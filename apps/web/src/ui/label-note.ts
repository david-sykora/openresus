/** A label and the note in brackets that ends it, as `ChoiceGroup` draws them (SX-78). */
export interface LabelWithNote {
  /** The text before the brackets. */
  readonly label: string;
  /** The bracketed part including its brackets, or `undefined` when the text has none. */
  readonly note: string | undefined;
}

/** A text that ends with one bracketed part: the name and the note, without the space between them. */
const NOTE_PATTERN = /^(.*\S)\s+(\([^()]*\))$/u;

/**
 * Splits "EtCO2 (capnometry)" into the name "EtCO2" and the note "(capnometry)", so that the note can
 * be drawn muted (SX-78). A text without a bracketed ending stays whole.
 *
 * @param text - The label as the catalogue has it.
 */
export function splitLabelNote(text: string): LabelWithNote {
  const match = NOTE_PATTERN.exec(text);
  const label = match?.[1];
  const note = match?.[2];
  return label === undefined || note === undefined
    ? { label: text, note: undefined }
    : { label, note };
}
