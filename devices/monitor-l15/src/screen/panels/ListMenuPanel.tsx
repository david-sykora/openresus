import { For } from "solid-js";

import { LIST_MENU } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";

import type { Component } from "solid-js";

/** Props of {@link ListMenuPanel}. */
export interface ListMenuPanelProps {
  /** The title in the bold yellow title bar. */
  readonly title: string;
  /** The items, top to bottom. */
  readonly items: readonly string[];
  /** Index of the highlighted item: a full-width blue band with white text. */
  readonly highlighted: number;
}

/**
 * The column menu of the `Lead` and `Size` menus (L15-ECG-012, L15-ECG-003): a
 * dark title bar with the title, a grey body and the items centred with a
 * pitch of 22 px.
 */
export const ListMenuPanel: Component<ListMenuPanelProps> = (props) => {
  const bodyTop = LIST_MENU.titleTop + LIST_MENU.titleHeight;
  const bodyHeight = (): number => props.items.length * LIST_MENU.itemPitch;
  const centre = LIST_MENU.x + LIST_MENU.width / 2;
  return (
    <g data-testid="list-menu">
      <rect
        x={LIST_MENU.x}
        y={LIST_MENU.titleTop}
        width={LIST_MENU.width}
        height={LIST_MENU.titleHeight + bodyHeight() + LIST_MENU.frame}
        fill={MENU_COLOURS.frame}
      />
      <rect
        x={LIST_MENU.x + LIST_MENU.frame}
        y={LIST_MENU.titleTop + LIST_MENU.frame}
        width={LIST_MENU.width - 2 * LIST_MENU.frame}
        height={LIST_MENU.titleHeight - LIST_MENU.frame}
        fill={MENU_COLOURS.titleBar}
      />
      <ScreenText
        textClass="smallValue"
        x={centre}
        y={LIST_MENU.titleTop + LIST_MENU.titleBaseline}
        anchor="middle"
        fill={MENU_COLOURS.titleText}
      >
        {props.title}
      </ScreenText>
      <For each={props.items}>
        {(item, index) => {
          const top = (): number => bodyTop + index() * LIST_MENU.itemPitch;
          const current = (): boolean => index() === props.highlighted;
          return (
            <g data-testid={current() ? "list-menu-current" : "list-menu-item"}>
              <rect
                x={LIST_MENU.x + LIST_MENU.frame}
                y={top()}
                width={LIST_MENU.width - 2 * LIST_MENU.frame}
                height={LIST_MENU.itemPitch}
                fill={current() ? MENU_COLOURS.highlight : MENU_COLOURS.body}
              />
              <ScreenText
                textClass="smallValue"
                x={centre}
                y={top() + LIST_MENU.itemBaseline}
                anchor="middle"
                fill={current() ? MENU_COLOURS.highlightText : MENU_COLOURS.text}
              >
                {item}
              </ScreenText>
            </g>
          );
        }}
      </For>
    </g>
  );
};
