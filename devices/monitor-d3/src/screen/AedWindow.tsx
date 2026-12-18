import { Show } from "solid-js";

import { CablePictogram, CprPictogram, PadsPictogram } from "./AedPictograms.js";
import { PROMPT_CENTRE_X } from "./therapy-layout.js";
import { ChargeBar, ImpedanceIndicator, InfoLine, PadsTile, PromptLines } from "./TherapyParts.js";
import { WindowText } from "./Windows.js";

import type { AedPictogramId, AedWindowView } from "./aed-window-model.js";
import type { WindowView } from "./screen-views.js";
import type { PartProps } from "./TherapyParts.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link AedWindow}. */
export interface AedWindowProps extends PartProps {
  readonly view: AedWindowView;
}

/** Props of {@link Pictogram}. */
interface PictogramSlotProps extends PartProps {
  readonly id: AedPictogramId;
}

/** The pictogram of the state below the `AED` label: line drawings, and the pads tile of 07 for `shock` (D3-AED-013). */
const Pictogram: Component<PictogramSlotProps> = (props) => (
  <>
    <Show when={props.id === "cable"}>
      <CablePictogram {...props} />
    </Show>
    <Show when={props.id === "pads"}>
      <PadsPictogram {...props} />
    </Show>
    <Show when={props.id === "shock"}>
      <PadsTile {...props} />
    </Show>
    <Show when={props.id === "cpr"}>
      <CprPictogram {...props} />
    </Show>
  </>
);

/**
 * The contents of the AED therapy window (06): the pictogram, the prompt lines, the charge bar or
 * the countdown in `cprCountdown`, the contact impedance indicator, `Shocks:` and `Energy:` in the
 * right column. It draws a view built from the machine and the clock (UI-41); every position is a
 * constant of `aed-layout.ts` or `therapy-layout.ts`.
 */
export const AedWindow: Component<AedWindowProps> = (props) => (
  <g data-testid="aed-window">
    <PromptLines {...props} lines={props.view.lines} />
    <Show when={props.view.pictogram}>{(id) => <Pictogram {...props} id={id()} />}</Show>
    <Show when={props.view.barFillPx !== undefined}>
      <ChargeBar
        {...props}
        fillPx={props.view.barFillPx ?? 0}
        barTop={props.view.barTop}
        barHeight={props.view.barHeight}
        outlined
      />
    </Show>
    <Show when={props.view.countdown}>
      {(countdown) => (
        <WindowText
          look="countdown"
          x={PROMPT_CENTRE_X}
          capTop={props.top + countdown().capTop}
          anchor="middle"
          colours={props.colours}
        >
          {countdown().text}
        </WindowText>
      )}
    </Show>
    <Show when={props.view.impedance}>
      {(view) => <ImpedanceIndicator {...props} view={view()} />}
    </Show>
    <InfoLine {...props} view={props.view.shocks} valueTop={props.view.shocksTop} id="shock-line" />
    <InfoLine
      {...props}
      view={props.view.energy}
      valueTop={props.view.energyTop}
      id="energy-line"
    />
  </g>
);

/** Props of {@link AedWindowSlot}. */
export interface AedWindowSlotProps {
  readonly aed: Accessor<AedWindowView | undefined>;
  /** The therapy window of the layout; its top is the origin of the layout offsets. */
  readonly window: Accessor<WindowView | undefined>;
  readonly colours: PartProps["colours"];
  readonly therapy: PartProps["therapy"];
}

/** The AED window contents in the window of the layout, when both exist. */
export const AedWindowSlot: Component<AedWindowSlotProps> = (props) => (
  <Show when={props.aed()}>
    {(view) => (
      <AedWindow
        view={view()}
        top={props.window()?.box.top ?? 0}
        colours={props.colours}
        therapy={props.therapy}
      />
    )}
  </Show>
);
