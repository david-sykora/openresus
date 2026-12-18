import { For, createMemo, onMount } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { CloseButton } from "./CloseButton.js";
import { heartRateOf } from "./heart-rate.js";
import { resampleRecord } from "./resample.js";
import { drawSheet } from "./sheet-drawing.js";
import { SHEET_SIZE, sheetPlacement } from "./sheet-geometry.js";
import { headerTexts } from "./sheet-header.js";
import { SheetCellView, SheetHeaderLine, SheetMarks, SheetPaper } from "./sheet-parts.js";
import styles from "./TwelveLeadSheet.module.css";

import type { StageSize } from "../stage/stage-transform.js";
import type { TwelveLeadRecord } from "./twelve-lead-types.js";
import type { Component } from "solid-js";

/** Props of {@link TwelveLeadSheet}. */
export interface TwelveLeadSheetProps {
  /** The record to draw. */
  readonly record: TwelveLeadRecord;
  /** The number of the record on this page (`#n`). */
  readonly recordNumber: number;
  /** The translator of the device page. */
  readonly translator: Translator;
  /** The size of the stage the sheet is centred in. */
  readonly stage: StageSize;
  /** Called when the close button is pressed. */
  readonly onClose: () => void;
}

/**
 * The 12-lead sheet (TL-03 to TL-06, TL-08, TL-13): a paper at 7 px per mm centred in the stage
 * with a header line, three rows of four 2.5 s cells and the lead II strip, each row with a
 * calibration pulse, drawn as SVG from the record alone (TL-10). The trace is the re-sampled
 * signal of the record; a lead that was off is a dashed baseline. The close button gets the focus.
 */
export const TwelveLeadSheet: Component<TwelveLeadSheetProps> = (props) => {
  const drawing = createMemo(() => drawSheet(resampleRecord(props.record)));
  const texts = createMemo(() =>
    headerTexts(
      props.translator,
      props.record,
      props.recordNumber,
      heartRateOf(props.record.signal),
    ),
  );
  const place = createMemo(() => sheetPlacement(props.stage));
  let closeButton: HTMLButtonElement | undefined;
  onMount(() => {
    closeButton?.focus();
  });

  return (
    <div
      class={styles["sheet"]}
      role="dialog"
      aria-modal="true"
      aria-label={props.translator.t("common.deviceHost.twelveLead.title")}
      style={{
        left: `${String(place().x)}px`,
        top: `${String(place().y)}px`,
        width: `${String(SHEET_SIZE.width)}px`,
        height: `${String(SHEET_SIZE.height)}px`,
      }}
    >
      <svg
        class={styles["svg"]}
        width={SHEET_SIZE.width}
        height={SHEET_SIZE.height}
        viewBox={`0 0 ${String(SHEET_SIZE.width)} ${String(SHEET_SIZE.height)}`}
        role="img"
        aria-label={texts().join(", ")}
      >
        <SheetPaper grid={drawing().grid} />
        <SheetHeaderLine texts={texts()} />
        <SheetMarks calibrations={drawing().calibrations} columnMarks={drawing().columnMarks} />
        <For each={drawing().cells}>{(cell) => <SheetCellView cell={cell} />}</For>
      </svg>
      <CloseButton
        label={props.translator.t("common.deviceHost.twelveLead.close")}
        onClose={props.onClose}
        buttonRef={(element) => {
          closeButton = element;
        }}
      />
    </div>
  );
};
