import { For, Match, Show, Switch } from "solid-js";

import type { TranslationKey, Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { COUNTDOWN_ORIGIN, ICON_BOX, MESSAGE_BOX_COUNT, messageBox } from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BELL_OUTLINE } from "./Symbols.js";
import { textWidthPx } from "./text-metrics.js";
import { messageCapTops, messageLines } from "./text-wrap.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { IconSlotModel } from "../alarm/alarm-display.js";
import type { AreaBox, BoxKind } from "../messages/message-model.js";
import type { ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** The fill and text tokens of a box by its kind (B8-SCR-017). */
const BOX_COLOURS: Readonly<Record<BoxKind, readonly [keyof ScreenPalette, keyof ScreenPalette]>> =
  {
    high: ["alarmHighFill", "alarmHighText"],
    medium: ["alarmMediumFill", "alarmMediumText"],
    low: ["alarmLowFill", "alarmLowText"],
    info: ["alarmInfoFill", "alarmInfoText"],
  };

/** What the icon slot shows (B8-SCR-019, B8-ALM-089): the audio state icon and, below it, the countdown of a pause or the text of the selected audio-off group. */
export interface IconSlotState {
  /** The audio is paused, or off; `undefined` leaves the slot empty. */
  readonly icon: "paused" | "off" | undefined;
  /** The remaining time `m:ss` of the pause; `undefined` for none. */
  readonly countdown: string | undefined;
  /** The selected audio-off group while the icon is `off`; `undefined` for none. */
  readonly group: IconSlotModel["group"];
}

/** The slot while the alarm system shows no audio state. */
export const EMPTY_ICON_SLOT: IconSlotState = {
  icon: undefined,
  countdown: undefined,
  group: undefined,
};

/** The text below the audio-off indicator by group (B8-ALM-089). */
const GROUP_TEXT_KEYS: Readonly<Record<NonNullable<IconSlotState["group"]>, TranslationKey>> = {
  apnea: "device.monitorB8.screen.audioOffApnea",
  ecg: "device.monitorB8.screen.audioOffEcg",
  apneaEcg: "device.monitorB8.screen.audioOffApneaEcg",
  all: "device.monitorB8.screen.audioOffAll",
};

/** Props of {@link AlarmArea}. */
export interface AlarmAreaProps {
  /** The boxes from left to right, at most five (B8-SCR-018). */
  readonly boxes: readonly AreaBox[];
  readonly slot: IconSlotState;
  readonly i18n: Translator;
}

/** Props of {@link AudioIcon}. */
interface AudioIconProps {
  readonly icon: "paused" | "off";
}

/** The audio state icon, 40 x 40 px in the alarm red: a bell with a white cross while paused, a crossed bell while off (B8-SCR-019, B8-ALM-089). */
const AudioIcon: Component<AudioIconProps> = (props) => (
  <g
    data-testid="audio-icon"
    data-icon={props.icon}
    transform={`translate(${String(ICON_BOX.left)} ${String(ICON_BOX.top)}) scale(${String(ICON_BOX.width / 14)})`}
  >
    <path d={BELL_OUTLINE} fill={SCREEN_THEME.alarmHighFill} />
    <Switch>
      <Match when={props.icon === "paused"}>
        <path
          d="M4.5 4.5 L9.5 9.5 M9.5 4.5 L4.5 9.5"
          stroke={SCREEN_THEME.alarmHighText}
          stroke-width="1.2"
        />
      </Match>
      <Match when={props.icon === "off"}>
        <line
          x1="0.5"
          y1="0.5"
          x2="13.5"
          y2="13.5"
          stroke={SCREEN_THEME.background}
          stroke-width="2.4"
        />
        <line
          x1="0.5"
          y1="0.5"
          x2="13.5"
          y2="13.5"
          stroke={SCREEN_THEME.alarmHighFill}
          stroke-width="1.2"
        />
      </Match>
    </Switch>
  </g>
);

/** Props of {@link MessageBoxView}. */
interface MessageBoxProps {
  readonly box: AreaBox;
  /** The place, 1 to 5. */
  readonly number: number;
  readonly i18n: Translator;
}

/**
 * One message box: 152 x 97 px filled by the priority, the text centred horizontally and vertically in
 * at most three lines 28 px apart (B8-SCR-015 to B8-SCR-017). A box never flashes and takes no touch.
 */
const MessageBoxView: Component<MessageBoxProps> = (props) => {
  const place = (): ReturnType<typeof messageBox> => messageBox(props.number);
  const colours = (): readonly [keyof ScreenPalette, keyof ScreenPalette] =>
    BOX_COLOURS[props.box.kind];
  const lines = (): readonly string[] =>
    messageLines(plainText(props.i18n, props.box.textKey), (line) => textWidthPx(line, "message"));
  const capTops = (): readonly number[] =>
    messageCapTops(lines().length, place().top, place().height, TYPE_CLASSES.message.capPx);
  return (
    <g data-testid="message-box" data-kind={props.box.kind} data-message={props.box.key}>
      <rect
        x={place().left}
        y={place().top}
        width={place().width}
        height={place().height}
        fill={SCREEN_THEME[colours()[0]]}
      />
      <For each={lines()}>
        {(line, index) => (
          <ScreenText
            typeClass="message"
            anchor="middle"
            x={place().left + place().width / 2}
            y={baselineOf(capTops()[index()] ?? place().top, "message")}
            fill={SCREEN_THEME[colours()[1]]}
          >
            {line}
          </ScreenText>
        )}
      </For>
    </g>
  );
};

/**
 * The alarm area (B8-SCR-014): the icon slot at x 0..162 and up to five message boxes to its right,
 * nothing else. A touch on a box or on an empty part has no effect (B8-SCR-020, B8-OPT-009).
 */
export const AlarmArea: Component<AlarmAreaProps> = (props) => (
  <g data-testid="alarm-area">
    <Show when={props.slot.icon}>{(icon) => <AudioIcon icon={icon()} />}</Show>
    <Show when={props.slot.countdown}>
      {(countdown) => (
        <ScreenText
          typeClass="infoText"
          x={COUNTDOWN_ORIGIN.x}
          y={baselineOf(COUNTDOWN_ORIGIN.capTop, "infoText")}
          fill={SCREEN_THEME.infoText}
          testId="audio-countdown"
        >
          {countdown()}
        </ScreenText>
      )}
    </Show>
    <Show when={props.slot.group}>
      {(group) => (
        <ScreenText
          typeClass="infoText"
          x={COUNTDOWN_ORIGIN.x}
          y={baselineOf(COUNTDOWN_ORIGIN.capTop, "infoText")}
          fill={SCREEN_THEME.infoText}
          testId="audio-off-group"
        >
          {plainText(props.i18n, entryOf(GROUP_TEXT_KEYS, group()))}
        </ScreenText>
      )}
    </Show>
    <For each={props.boxes.slice(0, MESSAGE_BOX_COUNT)}>
      {(box, index) => <MessageBoxView box={box} number={index() + 1} i18n={props.i18n} />}
    </For>
  </g>
);
