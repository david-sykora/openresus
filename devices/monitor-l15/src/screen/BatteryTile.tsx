import { For, Show, createMemo } from "solid-js";

import { deriveLeds, tilesGrey } from "../machine/index.js";
import { batteryTileView } from "./battery-view.js";
import { BATTERY_TILE, TILE_X, UNRECOGNISED_MARK } from "./layout.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";
import { TILE_COLOURS } from "./theme.js";
import { TileFrame } from "./Tiles.js";

import type { WellNumber } from "../machine/battery.js";
import type { BatteryGlyph } from "./battery-view.js";
import type { Component } from "solid-js";

/** The grey silhouette of the battery tiles during the first second of `Energy delivered` (L15-MAN-027). */
const GREY_GLYPH: BatteryGlyph = { kind: "absent" };

const BAR_INDEXES: readonly number[] = Array.from({ length: BATTERY_TILE.bars.count }, (_, i) => i);

function glyphBars(glyph: BatteryGlyph, chargingBar: boolean | undefined): readonly string[] {
  const colours: string[] = BAR_INDEXES.map(() => TILE_COLOURS.slot);
  if (glyph.kind === "charged") {
    colours.fill(TILE_COLOURS.charged, 0, glyph.bars);
  } else if (glyph.kind === "low") {
    colours.splice(0, 1, TILE_COLOURS.low);
  } else if (glyph.kind === "veryLow") {
    colours.splice(0, 1, glyph.lit ? TILE_COLOURS.veryLow : TILE_COLOURS.slot);
  } else {
    return [];
  }
  if (chargingBar === true) {
    colours.splice(0, 1, TILE_COLOURS.veryLow);
  }
  return colours;
}

function bodyColour(glyph: BatteryGlyph): string {
  if (glyph.kind === "unrecognised") {
    return TILE_COLOURS.unrecognised;
  }
  return glyph.kind === "absent" ? TILE_COLOURS.absent : TILE_COLOURS.batteryBody;
}

/** Props of {@link BatteryTile}. */
export interface BatteryTileProps {
  readonly well: WellNumber;
}

/** Props of {@link BatteryBars}. */
interface BatteryBarsProps {
  readonly colours: readonly string[];
}

/** The bar slots of a battery, bottom first (L15-SCR-071). */
const BatteryBars: Component<BatteryBarsProps> = (props) => (
  <For each={BAR_INDEXES}>
    {(index) => (
      <Show when={props.colours.at(index)}>
        {(colour) => (
          <rect
            x={BATTERY_TILE.bars.x}
            y={
              BATTERY_TILE.bars.bottom - BATTERY_TILE.bars.height - index * BATTERY_TILE.bars.pitch
            }
            width={BATTERY_TILE.bars.width}
            height={BATTERY_TILE.bars.height}
            fill={colour()}
            data-testid="battery-bar"
          />
        )}
      </Show>
    )}
  </For>
);

/** A battery tile (L15-SCR-013, L15-SCR-071): well number, battery body, bars and the question mark. */
export const BatteryTile: Component<BatteryTileProps> = (props) => {
  const screen = useScreen();
  const chargingLit = createMemo(() => deriveLeds(screen.snapshot(), screen.nowMs()).charging.lit);
  const view = createMemo(() => {
    const { wells, inUse, auxConnected } = screen.snapshot().context;
    const grey = tilesGrey(screen.snapshot().context, screen.nowMs());
    const tile = batteryTileView({
      well: props.well,
      battery: props.well === 1 ? wells.well1 : wells.well2,
      inUse,
      auxConnected,
      chargingLit: chargingLit(),
      nowMs: screen.nowMs(),
    });
    /** L15-MAN-027: after a shock the batteries show as grey silhouettes for 1.0 s. */
    return grey ? { ...tile, glyph: GREY_GLYPH, chargingBar: undefined } : tile;
  });
  const { numberBox, body, terminal } = BATTERY_TILE;
  return (
    <TileFrame x={props.well === 1 ? TILE_X.well1 : TILE_X.well2}>
      <Show when={view().boxed}>
        <rect
          x={numberBox.x}
          y={numberBox.y}
          width={numberBox.width}
          height={numberBox.height}
          fill={TILE_COLOURS.numberBox}
          data-testid="well-box"
        />
      </Show>
      <ScreenText
        textClass="smallValue"
        x={BATTERY_TILE.numberCentreX}
        y={BATTERY_TILE.numberBaseline}
        anchor="middle"
        fill={view().boxed ? TILE_COLOURS.numberOnBox : TILE_COLOURS.text}
      >
        {String(props.well)}
      </ScreenText>
      <rect {...terminal} fill={bodyColour(view().glyph)} />
      <rect {...body} fill={bodyColour(view().glyph)} />
      <BatteryBars colours={glyphBars(view().glyph, view().chargingBar)} />
      <Show when={view().glyph.kind === "unrecognised"}>
        <ScreenText
          textClass="smallValue"
          x={BATTERY_TILE.questionX}
          y={BATTERY_TILE.questionBaseline}
          anchor="middle"
          fill={TILE_COLOURS.numberOnBox}
        >
          {UNRECOGNISED_MARK}
        </ScreenText>
      </Show>
    </TileFrame>
  );
};
