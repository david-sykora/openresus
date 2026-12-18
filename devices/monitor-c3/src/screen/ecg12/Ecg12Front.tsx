import { Show, createMemo } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { isPreview } from "../../ecg12/index.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../geometry.js";
import { MessageLine } from "../MessageLine.js";
import { messageLineText } from "../text-format.js";
import { Ecg12DestinationDialog } from "./Ecg12DestinationDialog.js";
import { Ecg12Dialog } from "./Ecg12Dialog.js";
import { Ecg12Frozen } from "./Ecg12Frozen.js";
import { Ecg12PreviewOverlay } from "./Ecg12PreviewOverlay.js";

import type { ScreenModel } from "../screen-model.js";
import type { Component } from "solid-js";

/** Props of {@link Ecg12Front}. */
export interface Ecg12FrontProps {
  readonly model: ScreenModel;
  readonly i18n: Translator;
}

/**
 * The layer over the traces while the diagnostic ECG is open (C3-L12-013, C3-L12-019, C3-L12-026,
 * C3-L12-027, C3-L12-050): in the preview the QRS markers and the no-signal line over the sweeps,
 * after `Start` the frozen grid, the patient dialog over it, and the message line over band line 1
 * (the power prompts, the power-down count and the Not Implemented notice). It takes the place of
 * the layer of the monitoring view, which has nothing to show while the 12-lead ECG is open.
 */
export const Ecg12Front: Component<Ecg12FrontProps> = (props) => {
  const previewing = createMemo(() => isPreview(props.model.ecg12().state));
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${String(SCREEN_WIDTH)} ${String(SCREEN_HEIGHT)}`}
      width={SCREEN_WIDTH}
      height={SCREEN_HEIGHT}
      data-testid="screen-front"
      data-ecg12
    >
      <Show when={previewing()} fallback={<Ecg12Frozen model={props.model} />}>
        <Ecg12PreviewOverlay model={props.model} />
      </Show>
      <Show when={props.model.ecg12().dialog}>
        {(dialog) => (
          <Ecg12Dialog dialog={dialog()} palette={props.model.palette()} i18n={props.i18n} />
        )}
      </Show>
      <Show when={props.model.ecg12().destinations}>
        {(destinations) => (
          <Ecg12DestinationDialog
            dialog={destinations()}
            palette={props.model.palette()}
            i18n={props.i18n}
          />
        )}
      </Show>
      <Show when={props.model.messageLine()}>
        {(line) => (
          <MessageLine
            text={messageLineText(props.i18n, line())}
            style={line().item.style}
            palette={props.model.palette()}
          />
        )}
      </Show>
    </svg>
  );
};
