import { For, Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { CurveFieldFill } from "./CurveField.js";
import { PANEL, fieldRect, separatorRects } from "./geometry.js";
import { PacerPanel } from "./PacerPanel.js";
import { SCREEN_THEME } from "./theme.js";
import { TherapyPanel } from "./TherapyPanel.js";

import type { CurveView } from "./curve-view.js";
import type { ScreenModel } from "./screen-model.js";
import type { ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link CurveAreaBack}. */
export interface CurveAreaBackProps {
  readonly model: ScreenModel;
  readonly curves: readonly CurveView[];
  readonly i18n: Translator;
}

/**
 * The part of the curve area under the canvases: the separators, the fill of each curve field
 * (the highlight fill shows through the erase gap, C3-SCR-030, C3-SCR-047) and, in AED, manual and
 * pacer mode, the panel with its softkey row in the colour of the mode (C3-SCR-006, C3-SCR-043),
 * with the therapy panel (C3-MAN-005) or the pacer panel (C3-PAC-009) on it.
 */
export const CurveAreaBack: Component<CurveAreaBackProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.model.palette());
  const mode = (): "monitoring" | "aed" | "manual" | "pacer" => props.model.view().mode;
  return (
    <>
      <For each={separatorRects(mode())}>
        {(rect) => (
          <rect
            x={rect.x}
            y={rect.y}
            width={rect.width}
            height={rect.height}
            fill={theme().separator}
          />
        )}
      </For>
      <For each={props.curves}>
        {(view) => (
          <CurveFieldFill
            rect={fieldRect(view.field)}
            palette={props.model.palette()}
            highlighted={props.model.highlightedField() === view.field}
          />
        )}
      </For>
      <Show when={mode() !== "monitoring" && props.model.panelDrawn()}>
        <rect
          data-testid="panel"
          x={PANEL.x}
          y={PANEL.y}
          width={PANEL.width}
          height={PANEL.height}
          fill={mode() === "pacer" ? theme().pacerFill : theme().defibFill}
        />
      </Show>
      <Show when={props.model.therapy()}>
        {(display) => (
          <TherapyPanel display={display()} palette={props.model.palette()} i18n={props.i18n} />
        )}
      </Show>
      <Show when={props.model.pacer()}>
        {(display) => (
          <PacerPanel display={display()} palette={props.model.palette()} i18n={props.i18n} />
        )}
      </Show>
    </>
  );
};
