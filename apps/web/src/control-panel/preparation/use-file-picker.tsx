import type { ImportFile } from "./import-request.js";
import type { JSX } from "solid-js";

/** A hidden file input and the way to open it (SI-60, SI-63). */
export interface FilePicker {
  /** The input element; render it once, next to the button that opens it. */
  readonly input: JSX.Element;
  /** Opens the file dialog of the browser. */
  readonly open: () => void;
}

/** The file types the input offers (SI-60). */
const ACCEPTED_FILES = ".yaml,.yml";

/**
 * A hidden `<input type="file" accept=".yaml,.yml">` (SI-60). The chosen file is handed to `onFile`
 * and the input is cleared, so choosing the same file again fires again ("Upload again", SI-63).
 *
 * @param onFile - Called with the chosen file.
 */
export function createFilePicker(onFile: (file: ImportFile) => void): FilePicker {
  let element: HTMLInputElement | undefined;
  return {
    input: (
      <input
        ref={(node) => {
          element = node;
        }}
        type="file"
        accept={ACCEPTED_FILES}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        data-testid="scenario-import-input"
        onChange={(event) => {
          const file = event.currentTarget.files?.item(0);
          event.currentTarget.value = "";
          if (file !== null && file !== undefined) {
            onFile(file);
          }
        }}
      />
    ),
    open: (): void => {
      element?.click();
    },
  };
}
