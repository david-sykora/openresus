import { Show } from "solid-js";

import { ScreenText } from "./ScreenText.js";
import {
  ENERGY_VALUE_TOP,
  PROMPT_CENTRE_X,
  SHOCKS_VALUE_TOP,
  SYNC_HEIGHT,
  SYNC_LEFT,
  SYNC_TEXT_TOP,
  SYNC_TOP,
  SYNC_WIDTH,
} from "./therapy-layout.js";
import { ChargeBar, ImpedanceIndicator, InfoLine, PadsTile, PromptLines } from "./TherapyParts.js";
import { baselineOf } from "./typography.js";
import { WindowText } from "./Windows.js";

import type { ManualWindowView } from "./manual-window-model.js";
import type { PaletteColours } from "./palette.js";
import type { WindowView } from "./screen-views.js";
import type { TherapyColours } from "./theme.js";
import type { PartProps } from "./TherapyParts.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link SyncLabel}. */
interface SyncLabelProps extends PartProps {
  readonly text: string;
  /** The box is in its lit phase. */
  readonly lit: boolean;
}

/** The `SYNC` label: a green box in its lit phase, the text always (D3-SYN-004, D3-SYN-005). */
const SyncLabel: Component<SyncLabelProps> = (props) => (
  <g data-testid="sync-label" data-lit={props.lit ? "true" : "false"}>
    <Show when={props.lit}>
      <rect
        x={SYNC_LEFT}
        y={props.top + SYNC_TOP}
        width={SYNC_WIDTH}
        height={SYNC_HEIGHT}
        rx={3}
        fill={props.therapy.syncBox}
        data-testid="sync-box"
      />
    </Show>
    <ScreenText
      typeClass="therapyInfo"
      x={SYNC_LEFT + SYNC_WIDTH / 2}
      y={baselineOf(props.top + SYNC_TEXT_TOP, "therapyInfo")}
      fill={props.colours.therapyLabel}
      anchor="middle"
      testId="sync-text"
    >
      {props.text}
    </ScreenText>
  </g>
);

/** Props of {@link ManualWindow}. */
export interface ManualWindowProps extends PartProps {
  readonly view: ManualWindowView;
}

/**
 * The contents of the Manual Defib therapy window (07, 08): the prompt lines and the energy number in
 * `therapyPrompt`, the charge bar, the pads tile, the contact impedance indicator, the `SYNC` label
 * and `Energy:` and `Shocks:` in the right column. It draws a view built from the machine and the
 * clock (UI-41); every position is a constant of `therapy-layout.ts`.
 */
export const ManualWindow: Component<ManualWindowProps> = (props) => (
  <g data-testid="manual-window">
    <PromptLines {...props} lines={props.view.lines} />
    <Show when={props.view.energyNumber}>
      {(number) => (
        <WindowText
          look="energy"
          x={PROMPT_CENTRE_X}
          capTop={props.top + number().capTop}
          anchor="middle"
          colours={props.colours}
        >
          {number().text}
        </WindowText>
      )}
    </Show>
    <Show when={props.view.barFillPx !== undefined}>
      <ChargeBar {...props} fillPx={props.view.barFillPx ?? 0} />
    </Show>
    <Show when={props.view.padsTile}>
      <PadsTile {...props} />
    </Show>
    <Show when={props.view.impedance}>
      {(view) => <ImpedanceIndicator {...props} view={view()} />}
    </Show>
    <Show when={props.view.sync}>
      {(sync) => <SyncLabel {...props} text={sync().text} lit={sync().lit} />}
    </Show>
    <InfoLine {...props} view={props.view.energy} valueTop={ENERGY_VALUE_TOP} id="energy-line" />
    <InfoLine {...props} view={props.view.shocks} valueTop={SHOCKS_VALUE_TOP} id="shock-line" />
  </g>
);

/** Props of {@link ManualWindowSlot}. */
export interface ManualWindowSlotProps {
  readonly manual: Accessor<ManualWindowView | undefined>;
  /** The therapy window of the layout; its top is the origin of the layout offsets. */
  readonly window: Accessor<WindowView | undefined>;
  readonly colours: PaletteColours;
  readonly therapy: TherapyColours;
}

/** The Manual Defib window contents in the window of the layout, when both exist. */
export const ManualWindowSlot: Component<ManualWindowSlotProps> = (props) => (
  <Show when={props.manual()}>
    {(view) => (
      <ManualWindow
        view={view()}
        top={props.window()?.box.top ?? 0}
        colours={props.colours}
        therapy={props.therapy}
      />
    )}
  </Show>
);
