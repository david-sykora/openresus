import { For, Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { keyFocusId } from "../menus/panel-ids.js";
import { plainText } from "../plain-text.js";
import { labelLines } from "./label-lines.js";
import { Label } from "./Label.js";
import { BELL_ICON, HOME_ICON, KEY_LINE_PITCH_PX } from "./menu-bar-layout.js";
import { FocusOutline } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";

import type { MenuKeyView } from "../machine/menu-bar.js";
import type { ScreenBox } from "./layout.js";
import type { Component } from "solid-js";

/** The house of the Home key, in a box of 24 x 22 px (B8-SCR-049). */
const HOUSE_PATH =
  "M12 0 L24 11 L20.5 11 L20.5 22 L14.5 22 L14.5 14 L9.5 14 L9.5 22 L3.5 22 L3.5 11 L0 11 Z";

/** The roof chevron above the house, as wide as the roof; its apex is 3 px above the apex of the house (B8-SCR-049). */
const ROOF_CHEVRON = "M0.5 12.5 L12 2 L23.5 12.5";

/** The outline bell of the audio pause key in a box of 20 x 22 px: the body, the clapper and two short rays above the shoulders (B8-SCR-061). */
const BELL_BODY =
  "M10 2 C6 2 4.5 5.5 4.5 9 L4.5 14.5 L2 18 L18 18 L15.5 14.5 L15.5 9 C15.5 5.5 14 2 10 2 Z M7.5 20.5 L12.5 20.5";
const BELL_RAYS = "M1.5 3 L3.5 5 M18.5 3 L16.5 5";

/** Props of {@link MenuBar}. */
export interface MenuBarProps {
  readonly keys: readonly MenuKeyView[];
  /** The focus id; the key that has it gets the outline (B8-SCR-079). */
  readonly focus: string | undefined;
  readonly i18n: Translator;
}

interface IconProps {
  readonly box: ScreenBox;
}

/** The top-left corner of an icon of a size, centred in the key. */
function centredIn(box: ScreenBox, width: number, height: number): string {
  const x = box.left + Math.floor((box.width - width) / 2);
  const y = box.top + Math.floor((box.height - height) / 2);
  return `translate(${String(x)} ${String(y)})`;
}

/** The house with its roof chevron, the group centred in the key. */
const HouseIcon: Component<IconProps> = (props) => (
  <g data-testid="icon-house" transform={centredIn(props.box, HOME_ICON.width, HOME_ICON.height)}>
    <path
      data-testid="icon-house-body"
      d={HOUSE_PATH}
      fill={SCREEN_THEME.keyIconDark}
      transform={`translate(0 ${String(HOME_ICON.houseTop)})`}
    />
    <path
      data-testid="icon-house-roof"
      d={ROOF_CHEVRON}
      fill="none"
      stroke={SCREEN_THEME.keyIconDark}
      stroke-width={HOME_ICON.chevronStroke}
    />
  </g>
);

/** The outline bell, centred in the key. */
const BellIcon: Component<IconProps> = (props) => (
  <g data-testid="icon-bell" transform={centredIn(props.box, BELL_ICON.width, BELL_ICON.height)}>
    <path
      data-testid="icon-bell-body"
      d={BELL_BODY}
      fill="none"
      stroke={SCREEN_THEME.keyIconDark}
      stroke-width={BELL_ICON.stroke}
      stroke-linejoin="round"
      stroke-linecap="round"
    />
    <path
      data-testid="icon-bell-rays"
      d={BELL_RAYS}
      fill="none"
      stroke={SCREEN_THEME.keyIconDark}
      stroke-width={BELL_ICON.stroke}
      stroke-linecap="round"
    />
  </g>
);

/**
 * The main menu bar (B8-SCR-049 to B8-SCR-067): twelve keys y 958..1019 with square corners and no
 * outline, the labels white and centred in two lines with a 25 px pitch, the Home and audio pause
 * icons dark and centred. The fills come from the key views (B8-SCR-064 to B8-SCR-066); the
 * focused key has the 3 px outline (B8-SCR-079). A key has no pressed look (B8-SCR-067).
 */
export const MenuBar: Component<MenuBarProps> = (props) => (
  <g data-testid="menu-bar">
    <For each={props.keys}>
      {(key) => (
        <g
          data-testid="menu-key"
          data-key={key.id}
          data-fill={key.fill}
          data-focused={props.focus === keyFocusId(key.id)}
        >
          <rect
            x={key.box.left}
            y={key.box.top}
            width={key.box.width}
            height={key.box.height}
            fill={SCREEN_THEME[key.fill]}
          />
          <Show when={key.labelKey}>
            {(labelKey) => (
              <Label
                lines={labelLines(plainText(props.i18n, labelKey()), "key", key.box.width)}
                typeClass="key"
                anchor="middle"
                x={key.box.left + key.box.width / 2}
                top={key.box.top}
                height={key.box.height}
                pitch={KEY_LINE_PITCH_PX}
                fill={SCREEN_THEME.keyText}
              />
            )}
          </Show>
          <Show when={key.icon === "house"}>
            <HouseIcon box={key.box} />
          </Show>
          <Show when={key.icon === "bell"}>
            <BellIcon box={key.box} />
          </Show>
          <Show when={props.focus === keyFocusId(key.id)}>
            <FocusOutline box={key.box} colour={SCREEN_THEME.focus} />
          </Show>
        </g>
      )}
    </For>
  </g>
);
