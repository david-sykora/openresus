import { MENU_PANEL, PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";

import type { Component, JSX } from "solid-js";

/** Props of {@link MenuPanel}. */
export interface MenuPanelProps {
  /** Title text, path segments already joined by ` / ` (L15-SCR-051). */
  readonly title: string;
  /** Colour of the body; the menu body unless a dialog uses its own (L15-SCR-112). */
  readonly body?: string;
  /** Height of the panel; the menu height unless a panel ends higher (the therapy panels). */
  readonly height?: number;
  readonly children?: JSX.Element;
}

/**
 * The menu panel (L15-SCR-120): 477 x 269 px at x 163, y 155 with the 2 px
 * frame, the title bar with the centred title, and the two rules under it. The
 * content is drawn in panel-local px.
 */
export const MenuPanel: Component<MenuPanelProps> = (props) => {
  const height = (): number => props.height ?? MENU_PANEL.height;
  return (
    <g
      transform={`translate(${String(MENU_PANEL.x)} ${String(MENU_PANEL.y)})`}
      data-testid="menu-panel"
    >
      <rect x={0} y={0} width={MENU_PANEL.width} height={height()} fill={MENU_COLOURS.frame} />
      <rect
        x={PANEL.frame}
        y={PANEL.titleBar}
        width={MENU_PANEL.width - 2 * PANEL.frame}
        height={height() - PANEL.titleBar - PANEL.frame}
        fill={props.body ?? MENU_COLOURS.body}
      />
      <rect
        x={PANEL.frame}
        y={PANEL.frame}
        width={MENU_PANEL.width - 2 * PANEL.frame}
        height={PANEL.titleBar - PANEL.frame}
        fill={MENU_COLOURS.titleBar}
      />
      <rect
        x={PANEL.frame}
        y={PANEL.titleBar}
        width={MENU_PANEL.width - 2 * PANEL.frame}
        height={PANEL.titleRuleDark}
        fill={MENU_COLOURS.frame}
      />
      <rect
        x={PANEL.frame}
        y={PANEL.titleBar + PANEL.titleRuleDark}
        width={MENU_PANEL.width - 2 * PANEL.frame}
        height={PANEL.titleRuleLight}
        fill={MENU_COLOURS.titleRule}
      />
      <ScreenText
        textClass="menuTitle"
        x={MENU_PANEL.width / 2}
        y={PANEL.titleBaseline}
        anchor="middle"
        fill={MENU_COLOURS.titleText}
      >
        {props.title}
      </ScreenText>
      {props.children}
    </g>
  );
};
