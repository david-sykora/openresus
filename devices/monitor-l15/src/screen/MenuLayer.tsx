import { Match, Show, Switch, createMemo } from "solid-js";

import { currentLevel, menuTitlePath } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";

import { sizeText } from "../monitoring/index.js";
import { plainText } from "../plain-text.js";
import { MENU_TITLE_SEPARATOR } from "./layout.js";
import { hasValueRows } from "./menu-rows.js";
import { CommandList } from "./panels/CommandList.js";
import { ListMenuPanel } from "./panels/ListMenuPanel.js";
import { MenuPanel } from "./panels/MenuPanel.js";
import { useScreen } from "./screen-context.js";
import { TwelveLeadPromptLayer } from "./TwelveLeadPromptLayer.js";
import { ValueMenuRows } from "./ValueMenuRows.js";

import type { DefinedMenu, ListItem, ListMenu, PlaceholderMenu } from "../menus/index.js";
import type { Ch1Source } from "../monitoring/index.js";
import type { ScreenModel } from "./screen-model.js";
import type { Component } from "solid-js";

/** Props of {@link DefinedMenuView}. */
interface DefinedMenuViewProps {
  readonly menu: DefinedMenu;
}

/** The title of a defined menu: the path of the menus, the channel dialog with its channel number (L15-SCR-051, SC-079). */
function titleOf(menu: DefinedMenu, screen: ScreenModel): string {
  if (menu.channel !== undefined) {
    const channel = menu.channel === "channel3" ? "3" : "2";
    return screen.i18n.t("device.monitorL15.menu.channel.title", { channel });
  }
  return menuTitlePath(menu.state)
    .map((key) => plainText(screen.i18n, key))
    .join(MENU_TITLE_SEPARATOR);
}

/**
 * A menu defined by the SDK: its title is the path of the menus joined by ` / ` (L15-SCR-051). The
 * `Options` and `CPR Metronome` menus list commands (L15-SCR-121); the area menus list labels
 * and values (L15-SCR-122) with a drop-down or a value bar.
 */
const DefinedMenuView: Component<DefinedMenuViewProps> = (props) => {
  const screen = useScreen();
  const items = createMemo(() =>
    currentLevel(props.menu.state).menu.items.map((item) => plainText(screen.i18n, item.labelKey)),
  );
  return (
    <MenuPanel title={titleOf(props.menu, screen)}>
      <Show
        when={hasValueRows(props.menu.state)}
        fallback={
          <CommandList items={items()} highlighted={currentLevel(props.menu.state).highlighted} />
        }
      >
        <ValueMenuRows menu={props.menu} />
      </Show>
    </MenuPanel>
  );
};

/** The text keys of the leads of the `Lead` menu; the chest leads have none and show their name (OQ-154). */
const LEAD_ROW_KEYS: ReadonlyMap<Ch1Source, TranslationKey> = new Map<Ch1Source, TranslationKey>([
  ["paddles", "device.monitorL15.menu.lead.row.paddles"],
  ["I", "device.monitorL15.menu.lead.row.i"],
  ["II", "device.monitorL15.menu.lead.row.ii"],
  ["III", "device.monitorL15.menu.lead.row.iii"],
  ["aVR", "device.monitorL15.menu.lead.row.avr"],
  ["aVL", "device.monitorL15.menu.lead.row.avl"],
  ["aVF", "device.monitorL15.menu.lead.row.avf"],
]);

/** Props of {@link ListMenuView}. */
interface ListMenuViewProps {
  readonly menu: ListMenu;
}

/** The `Lead` and `Size` menus (L15-ECG-012, L15-ECG-003): a column over the lead label. */
const ListMenuView: Component<ListMenuViewProps> = (props) => {
  const screen = useScreen();
  const textOf = (item: ListItem): string => {
    if (item.kind === "size") {
      return sizeText(item.index);
    }
    if (item.entry.kind === "combo") {
      return plainText(screen.i18n, "device.monitorL15.menu.lead.row.iiCo2");
    }
    const { source } = item.entry;
    const key = LEAD_ROW_KEYS.get(source);
    return key === undefined ? source : plainText(screen.i18n, key);
  };
  return (
    <ListMenuPanel
      title={plainText(
        screen.i18n,
        props.menu.id === "lead"
          ? "device.monitorL15.menu.lead.title"
          : "device.monitorL15.menu.size.title",
      )}
      items={props.menu.items.map(textOf)}
      highlighted={props.menu.highlighted}
    />
  );
};

/** The 12-lead age and sex prompts are drawn by {@link TwelveLeadPromptLayer}, not as placeholders (SC-150, SC-151). */
function isTwelveLeadPrompt(menu: PlaceholderMenu): boolean {
  return menu.id === "twelveLeadAge" || menu.id === "twelveLeadSex";
}

/**
 * The open menu above the lower channels (L15-SCR-050): the `Options` menu as a list of commands,
 * the area menus, the 12-lead age and sex prompts and, for every menu without rows, the
 * `Not Implemented` panel of the features that are not in 1.0 (L15-OPT-008, docs/ideas.md).
 */
export const MenuLayer: Component = () => {
  const screen = useScreen();
  const menu = (): DefinedMenu | ListMenu | PlaceholderMenu | undefined =>
    screen.snapshot().context.menu;
  const placeholder = (): PlaceholderMenu | undefined => {
    const open = menu();
    return open?.kind === "placeholder" && !isTwelveLeadPrompt(open) ? open : undefined;
  };
  return (
    <>
      <Switch>
        <Match when={placeholder()}>
          <MenuPanel title={screen.i18n.t("device.monitorL15.menu.notImplemented.title")} />
        </Match>
        <Match when={menu()} keyed>
          {(current) => {
            if (current.kind === "placeholder") {
              return undefined;
            }
            return current.kind === "list" ? (
              <ListMenuView menu={current} />
            ) : (
              <DefinedMenuView menu={current} />
            );
          }}
        </Match>
      </Switch>
      <TwelveLeadPromptLayer />
    </>
  );
};
