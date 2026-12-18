import { For, Show } from "solid-js";

import type { SpeakerLevel } from "../../menus/softkey-label.js";
import type { SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/** The speaker symbol of the `QRS/PT` softkey: 14 x 11 px, the waves included (C3-ECG-023). */
export const SPEAKER_SIZE = { width: 14, height: 11 } as const;

/** Props of {@link SpeakerSymbol}. */
export interface SpeakerSymbolProps extends SymbolProps {
  readonly level: SpeakerLevel;
}

function wavesOf(level: SpeakerLevel): number {
  switch (level) {
    case "crossed":
    case "plain":
      return 0;
    case "oneWave":
      return 1;
    case "twoWaves":
      return 2;
    case "threeWaves":
      return 3;
  }
}

/**
 * The speaker symbol for a volume: the plain speaker, with one, two or three waves, or crossed out
 * for `Off` (C3-ECG-023). It is drawn as a shape in the colour of the label.
 */
export const SpeakerSymbol: Component<SpeakerSymbolProps> = (props) => {
  const at = (dx: number, dy: number): string => `${String(props.x + dx)},${String(props.y + dy)}`;
  const waves = (): readonly number[] =>
    Array.from({ length: wavesOf(props.level) }, (_, index) => index);
  return (
    <g
      data-symbol="speaker"
      data-level={props.level}
      fill="none"
      stroke={props.colour}
      stroke-width="1"
    >
      <polygon
        fill={props.colour}
        points={[at(0, 4), at(3, 4), at(7, 1), at(7, 10), at(3, 7), at(0, 7)].join(" ")}
      />
      <For each={waves()}>
        {(index) => (
          <path
            d={`M${at(8.5 + index * 2, 3.5 - index * 0.5)} Q${at(10.5 + index * 2, 5.5)} ${at(8.5 + index * 2, 7.5 + index * 0.5)}`}
          />
        )}
      </For>
      <Show when={props.level === "crossed"}>
        <path data-symbol="cross" d={`M${at(9, 3)} L${at(13, 8)} M${at(13, 3)} L${at(9, 8)}`} />
      </Show>
    </g>
  );
};
