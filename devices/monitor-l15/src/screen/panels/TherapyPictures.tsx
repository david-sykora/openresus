import { For } from "solid-js";

import type { LayoutRect } from "@openresus/device-sdk";

import { THERAPY_COLOURS } from "../theme.js";
import {
  DEVICE_DRAWING,
  PAD_CORNER,
  PAD_RECTS,
  TORSO_DRAWING,
  TORSO_STROKES,
  arrowPath,
  fieldRect,
  smoothPath,
} from "../therapy-drawings.js";
import { PICTURE_FIELD } from "../therapy-layout.js";

import type { FractionRect } from "../therapy-drawings.js";
import type { Component, JSX } from "solid-js";

/** Props of the two pictures. */
export interface PictureProps {
  /** The flashing parts (pads, arrow) are on at this instant (OQ-133). */
  readonly flashOn: boolean;
}

/** Props of {@link PictureField}. */
interface PictureFieldProps {
  readonly children: JSX.Element;
}

/** The white picture field under the text line; the drawing is in field px. */
const PictureField: Component<PictureFieldProps> = (props) => (
  <g
    transform={`translate(${String(PICTURE_FIELD.x)} ${String(PICTURE_FIELD.y)})`}
    data-testid="picture-field"
  >
    <rect
      x={0}
      y={0}
      width={PICTURE_FIELD.width}
      height={PICTURE_FIELD.height}
      fill={THERAPY_COLOURS.pictureField}
    />
    {props.children}
  </g>
);

/**
 * The picture of `Connect electrodes` (L15-MAN-011): the torso in dark grey lines (smooth curves
 * through the points of `TORSO_STROKES`), the light cable plug at the neck and two pads
 * that alternate between an outline and a fill (OQ-133, OQ-282).
 */
export const ElectrodesPicture: Component<PictureProps> = (props) => {
  const plug = fieldRect(TORSO_DRAWING.plug, PICTURE_FIELD);
  return (
    <PictureField>
      <For each={TORSO_STROKES}>
        {(stroke) => (
          <path
            data-testid="torso-stroke"
            d={smoothPath(stroke, PICTURE_FIELD)}
            fill="none"
            stroke={THERAPY_COLOURS.torsoLine}
            stroke-width={TORSO_DRAWING.lineWidth}
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        )}
      </For>
      <rect
        data-testid="cable-plug"
        {...plug}
        rx={plug.width * TORSO_DRAWING.plugCorner}
        fill={THERAPY_COLOURS.plugFill}
      />
      <For each={PAD_RECTS}>
        {(rect) => {
          const pad = fieldRect(rect, PICTURE_FIELD);
          return (
            <rect
              data-testid="electrode-pad"
              data-filled={props.flashOn ? "true" : "false"}
              {...pad}
              rx={pad.width * PAD_CORNER}
              fill={props.flashOn ? THERAPY_COLOURS.padRed : THERAPY_COLOURS.pictureField}
              stroke={THERAPY_COLOURS.padRed}
              stroke-width={TORSO_DRAWING.lineWidth}
            />
          );
        }}
      </For>
    </PictureField>
  );
};

/** Props of {@link OutlineRect}. */
interface OutlineRectProps {
  readonly rect: LayoutRect;
  readonly radius: number;
  readonly lineWidth: number;
  readonly fill?: string;
}

/** A rounded rectangle drawn as a black outline. */
const OutlineRect: Component<OutlineRectProps> = (props) => (
  <rect
    {...props.rect}
    rx={props.radius}
    fill={props.fill ?? "none"}
    stroke={THERAPY_COLOURS.deviceLine}
    stroke-width={props.lineWidth}
  />
);

/**
 * The picture of `Connect cable` (L15-MAN-017): the device in black lines with the handle, the
 * bold screen frame filled grey-blue, the body with the left inner panel and the notch line, the
 * red therapy connector disc, the thick bar and the small red arrow that flashes
 * (OQ-133, OQ-282).
 */
export const CablePicture: Component<PictureProps> = (props) => {
  const { handle, screen, body, panel, notch, connector, bar } = DEVICE_DRAWING;
  const rectOf = (rect: FractionRect): LayoutRect => fieldRect(rect, PICTURE_FIELD);
  return (
    <PictureField>
      <OutlineRect rect={rectOf(body.rect)} radius={body.radius} lineWidth={body.lineWidth} />
      <OutlineRect rect={rectOf(handle.rect)} radius={handle.radius} lineWidth={handle.lineWidth} />
      <OutlineRect rect={rectOf(panel.rect)} radius={0} lineWidth={panel.lineWidth} />
      <OutlineRect
        rect={rectOf(screen.rect)}
        radius={screen.radius}
        lineWidth={screen.lineWidth}
        fill={THERAPY_COLOURS.pictureScreen}
      />
      <path
        data-testid="device-notch"
        d={smoothPath(notch.stroke, PICTURE_FIELD)}
        fill="none"
        stroke={THERAPY_COLOURS.deviceLine}
        stroke-width={notch.lineWidth}
        stroke-linecap="round"
      />
      <circle
        data-testid="connector"
        cx={connector.centre.x * PICTURE_FIELD.width}
        cy={connector.centre.y * PICTURE_FIELD.height}
        r={connector.radius * PICTURE_FIELD.width}
        fill={THERAPY_COLOURS.connectorRed}
        stroke={THERAPY_COLOURS.connectorLine}
        stroke-width={connector.lineWidth}
      />
      <rect data-testid="device-bar" {...rectOf(bar)} fill={THERAPY_COLOURS.deviceLine} />
      <path
        data-testid="cable-arrow"
        data-on={props.flashOn ? "true" : "false"}
        d={arrowPath(PICTURE_FIELD)}
        fill={THERAPY_COLOURS.arrowRed}
        opacity={props.flashOn ? 1 : 0}
      />
    </PictureField>
  );
};
