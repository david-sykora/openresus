import { For, Show } from "solid-js";

import { aedEnergyJ, tilesGrey } from "../machine/index.js";
import { ENERGY_TILE, TILE, TILE_GRADIENT_ID, TILE_X, WIRELESS } from "./layout.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";
import { TILE_COLOURS } from "./theme.js";

import type { Component, JSX } from "solid-js";

const QUARTER = Math.SQRT1_2;

/** Props of {@link TileFrame}. */
export interface TileFrameProps {
  /** Left edge of the tile in screen px. */
  readonly x: number;
  readonly children?: JSX.Element;
}

/** A status tile: rounded rectangle with the gradient and the lighter top edge (L15-SCR-070). */
export const TileFrame: Component<TileFrameProps> = (props) => (
  <g transform={`translate(${String(props.x)} 0)`}>
    <rect
      x={0}
      y={TILE.y}
      width={TILE.width}
      height={TILE.height}
      rx={TILE.radius}
      fill={`url(#${TILE_GRADIENT_ID})`}
    />
    <rect
      x={TILE.radius}
      y={TILE.y}
      width={TILE.width - 2 * TILE.radius}
      height={TILE.edgeHeight}
      fill={TILE_COLOURS.topEdge}
    />
    {props.children}
  </g>
);

function arcPath(cx: number, cy: number, radius: number): string {
  const dx = radius * QUARTER;
  return `M${String(cx + dx)},${String(cy - dx)} A${String(radius)},${String(radius)} 0 0 1 ${String(cx + dx)},${String(cy + dx)}`;
}

/**
 * The wireless tile (L15-SCR-012, L15-REP-025): indicator, blue square with the radio glyph, red X
 * when disabled. While wireless is on the indicator is lit (connected: "not connected" cannot be
 * reached in 1.0); while it is off the indicator is dark and the red X covers the tile.
 */
export const WirelessTile: Component = () => {
  const screen = useScreen();
  const disabled = (): boolean => !screen.snapshot().context.setup.transmission.wireless;
  const { indicator, square, glyph, cross } = WIRELESS;
  return (
    <TileFrame x={TILE_X.wireless}>
      <circle
        cx={indicator.cx}
        cy={indicator.cy}
        r={indicator.radius - indicator.ringWidth / 2}
        fill={disabled() ? TILE_COLOURS.wirelessUnlit : TILE_COLOURS.wirelessLit}
        stroke={TILE_COLOURS.wirelessRing}
        stroke-width={indicator.ringWidth}
        data-testid="wireless-indicator"
      />
      <rect
        x={square.x}
        y={square.y}
        width={square.width}
        height={square.height}
        rx={square.radius}
        fill={TILE_COLOURS.wirelessSquare}
        stroke={TILE_COLOURS.wirelessSquareEdge}
      />
      <circle
        cx={glyph.dotX}
        cy={glyph.dotY}
        r={glyph.dotRadius}
        fill={TILE_COLOURS.wirelessGlyph}
      />
      <For each={glyph.arcRadii}>
        {(radius) => (
          <path
            d={arcPath(glyph.dotX, glyph.dotY, radius)}
            fill="none"
            stroke={TILE_COLOURS.wirelessGlyph}
            stroke-width={glyph.strokeWidth}
          />
        )}
      </For>
      <Show when={disabled()}>
        <path
          d={`M0,${String(TILE.y)} L${String(TILE.width)},${String(TILE.y + TILE.height)} M${String(TILE.width)},${String(TILE.y)} L0,${String(TILE.y + TILE.height)}`}
          stroke={TILE_COLOURS.wirelessDisabled}
          stroke-width={cross.strokeWidth}
          fill="none"
          data-testid="wireless-disabled"
        />
      </Show>
    </TileFrame>
  );
};

/**
 * The energy tile (L15-SCR-014, L15-SCR-072): bolt and the selected energy (the energy of the next shock in the AED mode); not drawn without
 * therapy pads (OQ-245) or while the therapy cable is not connected (L15-MAN-018, OQ-135). For
 * the first 1.0 s of `Energy delivered` the tile is empty (L15-MAN-027).
 */
export const EnergyTile: Component = () => {
  const screen = useScreen();
  const shown = (): boolean =>
    screen.patient()?.attachments.pads === true && screen.snapshot().context.cableOk;
  const empty = (): boolean => tilesGrey(screen.snapshot().context, screen.nowMs());
  /** In the AED mode the tile shows the energy of the next shock (L15-AED-003). */
  const energyJ = (): number => {
    const { context } = screen.snapshot();
    return context.mode === "aed" ? aedEnergyJ(context) : context.settings.energyJ;
  };
  return (
    <Show when={shown()}>
      <TileFrame x={TILE_X.energy}>
        <Show when={!empty()}>
          <polygon
            points={ENERGY_TILE.bolt}
            fill={TILE_COLOURS.bolt}
            stroke={TILE_COLOURS.boltOutline}
            stroke-width={ENERGY_TILE.boltOutlineWidth}
            data-testid="energy-bolt"
          />
          <ScreenText
            textClass="smallValue"
            x={ENERGY_TILE.textX}
            y={ENERGY_TILE.textBaseline}
            anchor="middle"
            fill={TILE_COLOURS.text}
          >
            {screen.i18n.t("device.monitorL15.screen.energy", { energy: energyJ() })}
          </ScreenText>
        </Show>
      </TileFrame>
    </Show>
  );
};
