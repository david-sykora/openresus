import { Show, createMemo } from "solid-js";

import { sizeText } from "../monitoring/index.js";
import { LEAD_LABEL, OUTLINE_DASH, OUTLINE_STROKE } from "./layout.js";
import { outlineShape } from "./outline-rects.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";
import { OUTLINE_COLOUR } from "./theme.js";

import type { Component } from "solid-js";

/**
 * The lead and size label under the tiles (L15-SCR-015, L15-ECG-014), for
 * example `II x1.0` or `Paddles x1.0`, in the trace colour of channel 1. The
 * `Lead` and `Size` menus cover it, so it is not drawn while one is open.
 */
export const LeadLabel: Component = () => {
  const screen = useScreen();
  const label = createMemo(() => {
    const { context } = screen.snapshot();
    const lead = context.settings.channel1;
    return screen.i18n.t("device.monitorL15.screen.leadSize", {
      lead: lead === "paddles" ? screen.i18n.t("device.monitorL15.menu.lead.row.paddles") : lead,
      size: sizeText(context.monitoring.ecg.sizeIndex),
    });
  });
  const covered = (): boolean => {
    const id = screen.snapshot().context.menu?.id;
    return id === "lead" || id === "size";
  };
  return (
    <Show when={!covered()}>
      <ScreenText
        textClass="channelLabel"
        x={LEAD_LABEL.x}
        y={LEAD_LABEL.y}
        anchor="end"
        fill={screen.palette().leadLabel}
      >
        {label()}
      </ScreenText>
    </Show>
  );
};

/**
 * The outline of the speed dial (L15-SCR-054): a 2 px yellow rectangle with
 * square corners along the edge of the area, dashed when the area is not drawn
 * (L15-SCR-087).
 */
export const OutlineBox: Component = () => {
  const screen = useScreen();
  const shape = createMemo(() => {
    const outline = screen.snapshot().context.outline;
    return outline === undefined ? undefined : outlineShape(outline, screen.areas());
  });
  return (
    <Show when={shape()}>
      {(current) => (
        <rect
          x={current().rect.x + OUTLINE_STROKE / 2}
          y={current().rect.y + OUTLINE_STROKE / 2}
          width={current().rect.width - OUTLINE_STROKE}
          height={current().rect.height - OUTLINE_STROKE}
          fill="none"
          stroke={OUTLINE_COLOUR}
          stroke-width={OUTLINE_STROKE}
          stroke-dasharray={
            current().dashed
              ? `${String(OUTLINE_DASH.dash)} ${String(OUTLINE_DASH.gap)}`
              : undefined
          }
          data-testid="outline"
          data-dashed={current().dashed ? "true" : "false"}
        />
      )}
    </Show>
  );
};
