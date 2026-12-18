import { Show, untrack } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { FixedStage } from "../stage/FixedStage.js";
import { fixedStageSize } from "../stage/stage-transform.js";
import { RecordsButton } from "./RecordsButton.js";
import { TwelveLeadSheet } from "./TwelveLeadSheet.js";
import styles from "./TwelveLeadView.module.css";
import { createViewState } from "./view-state.js";

import type { TwelveLeadOpenRequest } from "../contract/contract-types.js";
import type { TwelveLeadEntry } from "./RecordsButton.js";
import type { Component } from "solid-js";

/** Props of {@link TwelveLeadView}. */
export interface TwelveLeadViewProps {
  /** The records of the page with their numbers. */
  readonly entries: readonly TwelveLeadEntry[];
  /** The device's latest request to open a record. */
  readonly openRequest: TwelveLeadOpenRequest | undefined;
  /** The display name of the device model, shown in the list. */
  readonly modelName: string;
  /** The translator of the device page. */
  readonly translator: Translator;
  /** Starts with the list open (the developer page); closed when omitted. */
  readonly initialListOpen?: boolean;
}

/**
 * The records button, its list and the sheet over a device page (TL-03, TL-11, TL-12, ADR 0026).
 * It is mounted in the host of the page, outside every device stage: its layer fills the host,
 * the button and the list sit in CSS px at the bottom right of the page, and the sheet is drawn
 * in an overlay `FixedStage` of 1920 x 1080 stage px (transparent) under a scrim over the whole
 * page, so the sheet has the same size on every model. It holds only view state: whether the list
 * is open and which record the sheet shows (`createViewState`). A new open request of the device
 * shows its record at once, in the same sheet; nothing here reaches the device.
 */
export const TwelveLeadView: Component<TwelveLeadViewProps> = (props) => {
  const state = createViewState({
    entries: () => props.entries,
    openRequest: () => props.openRequest,
    // The list starts open or closed once; a later change of the prop does not move it.
    initialListOpen: untrack(() => props.initialListOpen === true),
  });
  return (
    <div class={styles["layer"]} data-testid="twelve-lead-view" ref={state.setLayer}>
      <RecordsButton
        entries={props.entries}
        modelName={props.modelName}
        translator={props.translator}
        open={state.listOpen()}
        onToggle={state.toggleList}
        onOpenRecord={state.openRecord}
        buttonRef={state.setButton}
      />
      <Show when={state.openEntry()}>
        {(entry) => (
          <>
            <div class={styles["scrim"]} />
            <FixedStage stage={fixedStageSize}>
              <TwelveLeadSheet
                record={entry().record}
                recordNumber={entry().number}
                translator={props.translator}
                stage={fixedStageSize}
                onClose={state.closeSheet}
              />
            </FixedStage>
          </>
        )}
      </Show>
    </div>
  );
};
