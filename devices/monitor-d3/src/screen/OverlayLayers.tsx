import { For, Show } from "solid-js";

import { CursorOverlay } from "./CursorOverlay.js";
import { DialogFrame } from "./DialogFrame.js";
import { MenuPanel } from "./MenuPanel.js";

import type { DialogViewProps } from "./DialogFrame.js";
import type { CursorView } from "./overlay-model.js";
import type { PaletteColours } from "./palette.js";
import type { PanelView } from "./panel-view.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link OverlayLayers}. */
export interface OverlayLayersProps {
  readonly cursor: Accessor<CursorView | undefined>;
  readonly panel: Accessor<PanelView | undefined>;
  readonly dialogs: Accessor<readonly Omit<DialogViewProps, "colours">[]>;
  readonly colours: PaletteColours;
}

/**
 * What lies over the main screen: the cursor (hidden while a panel or dialog is open, D3-SCR-066),
 * the menu panel, and the dialogs, the one on top last (D3-SCR-075, D3-PWR-046). It draws the views
 * of `overlay-model.ts` and holds no logic (UI-41).
 */
export const OverlayLayers: Component<OverlayLayersProps> = (props) => (
  <>
    <Show when={props.cursor()}>
      {(view) => <CursorOverlay view={view()} colours={props.colours} />}
    </Show>
    <Show when={props.panel()}>
      {(view) => <MenuPanel view={view()} colours={props.colours} />}
    </Show>
    <For each={props.dialogs()}>
      {(dialog) => <DialogFrame {...dialog} colours={props.colours} />}
    </For>
  </>
);
