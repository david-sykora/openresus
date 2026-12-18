import { Show, createMemo } from "solid-js";

import {
  DISCHARGE_DIM_MS,
  aedDischargeDim,
  selectAedPanel,
  selectTherapyPanel,
} from "../machine/index.js";
import { aedPanelProps } from "./aed-panels.js";
import { SCREEN_SURFACE } from "./layout.js";
import { ManualDialogLayer } from "./ManualDialogLayer.js";
import { TherapyPanel } from "./panels/TherapyPanel.js";
import { useScreen } from "./screen-context.js";
import { DISCHARGE_DIM_OPACITY, THERAPY_COLOURS } from "./theme.js";
import { manualPanelProps } from "./therapy-panels.js";

import type { Component } from "solid-js";

/**
 * The therapy panel that shows over the home screen (layer 3 of "Panel resolution") and the
 * dialog of the Manual access that replaces the AED panel: under an open menu, which is drawn
 * after it (OQ-138).
 */
export const TherapyLayer: Component = () => {
  const screen = useScreen();
  const panel = createMemo(() => selectTherapyPanel(screen.snapshot()));
  const aedPanel = createMemo(() =>
    screen.snapshot().context.therapy.dialog === undefined
      ? selectAedPanel(screen.snapshot())
      : undefined,
  );
  return (
    <>
      <Show when={panel()}>
        {(id) => (
          <TherapyPanel
            {...manualPanelProps(id(), screen.i18n, screen.snapshot().context, screen.nowMs())}
          />
        )}
      </Show>
      <Show when={aedPanel()}>
        {(id) => (
          <TherapyPanel
            {...aedPanelProps(id(), screen.i18n, screen.snapshot().context, screen.nowMs())}
          />
        )}
      </Show>
      <ManualDialogLayer />
    </>
  );
};

/**
 * The whole screen black for the 0.35 s of a synchronised discharge, HR and SpO2 values too
 * (SC-047, L15-SYN-008). The channels keep sweeping underneath.
 */
export const SyncBlank: Component = () => {
  const screen = useScreen();
  return (
    <Show when={screen.screenId() === "SC-047"}>
      <rect
        data-testid="sync-blank"
        x={0}
        y={0}
        width={SCREEN_SURFACE.width}
        height={SCREEN_SURFACE.height}
        fill={THERAPY_COLOURS.blank}
      />
    </Show>
  );
};

/** The whole screen dimmed for the 0.3 s of the discharge (L15-MAN-021, L15-AED-018). */
export const DischargeDim: Component = () => {
  const screen = useScreen();
  const dimmed = (): boolean =>
    selectTherapyPanel(screen.snapshot()) === "discharge" ||
    (selectAedPanel(screen.snapshot()) === "energyDelivered" &&
      aedDischargeDim(screen.snapshot().context, screen.nowMs(), DISCHARGE_DIM_MS));
  return (
    <Show when={dimmed()}>
      <rect
        data-testid="discharge-dim"
        x={0}
        y={0}
        width={SCREEN_SURFACE.width}
        height={SCREEN_SURFACE.height}
        fill={THERAPY_COLOURS.dim}
        opacity={DISCHARGE_DIM_OPACITY}
      />
    </Show>
  );
};
