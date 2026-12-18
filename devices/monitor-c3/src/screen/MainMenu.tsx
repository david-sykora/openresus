import { Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { mainMenuBox, submenuBox, submenuWidth } from "./list-menu-layout.js";
import { ListMenuBox } from "./ListMenuBox.js";

import type { MainMenuModel, SubMenuModel } from "../machine/index.js";
import type { ListMenuItem } from "../menus/area-hooks.js";
import type { ListRowView } from "./ListMenuBox.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link MainMenu}. */
export interface MainMenuProps {
  /** The main menu, or its submenu, which keeps the main menu on the screen (C3-OPT-030). */
  readonly model: MainMenuModel | SubMenuModel;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

function rowsOf(
  items: readonly ListMenuItem[],
  highlighted: number,
  i18n: Translator,
): readonly ListRowView[] {
  return items.map((item, index) => ({
    text: plainText(i18n, item.textKey),
    highlighted: index === highlighted,
  }));
}

/**
 * The main menu with its 13 items, and its submenu to the left of it while one is open (C3-OPT-026
 * to C3-OPT-032, C3-OPT-038, C3-SCR-061 to C3-SCR-067): the main menu keeps its item highlighted
 * while the submenu stands beside it, the submenu has its first entry highlighted and a width that
 * fits its longest entry.
 */
export const MainMenu: Component<MainMenuProps> = (props) => {
  const main = (): ReturnType<typeof mainMenuBox> => mainMenuBox(props.model.items.length);
  const sub = (): SubMenuModel | undefined =>
    props.model.kind === "sub" ? props.model : undefined;
  return (
    <>
      <ListMenuBox
        testId="main-menu"
        box={main()}
        rows={rowsOf(props.model.items, props.model.highlightedItem, props.i18n)}
        palette={props.palette}
        triangles
      />
      <Show when={sub()}>
        {(open) => {
          const texts = (): readonly string[] =>
            open().entries.map((entry) => plainText(props.i18n, entry.textKey));
          return (
            <ListMenuBox
              testId="sub-menu"
              box={submenuBox(
                main(),
                open().highlightedItem,
                open().entries.length,
                submenuWidth(texts()),
              )}
              rows={rowsOf(open().entries, open().highlightedEntry, props.i18n)}
              palette={props.palette}
              triangles={false}
            />
          );
        }}
      </Show>
    </>
  );
};
