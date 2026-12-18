import { For, Show, createEffect, createSignal, onCleanup } from "solid-js";

import styles from "./MenuButton.module.css";
import { itemAt, nextRovingIndex } from "./roving-index.js";

import type { Component } from "solid-js";

/** Which edge of the button the menu grows from. */
export type MenuAlign = "start" | "end";

/** One action of a {@link MenuButton}. */
export interface MenuAction {
  /** Stable id. */
  readonly id: string;
  /** Visible label. It is also the accessible name unless {@link MenuAction.accessibleName} is set. */
  readonly label: string;
  /** Complete accessible name when the visible label carries a decorative mark (FX-06). */
  readonly accessibleName?: string;
  /** Optional muted hint under the label (DV-07). */
  readonly hint?: string;
  /** Called when the action is chosen. The menu then closes. */
  readonly onSelect: () => void;
  /** Greyed and not activatable. */
  readonly disabled?: boolean;
  /** `danger` draws the label in the danger colour (an action that ends something, MX-86). */
  readonly tone?: "danger";
  /** Draws a separator above the action, so the actions that end something stand apart (MX-86). */
  readonly separatorBefore?: boolean;
}

/** Props of {@link MenuButton}. */
export interface MenuButtonProps {
  /** Accessible name of the button, for example "More". */
  readonly label: string;
  /**
   * Visible text of the button. Defaults to {@link MenuButtonProps.label}.
   * Use a short glyph when the long name is only for accessibility (DV-07).
   */
  readonly text?: string;
  /** Id of the menu element. */
  readonly menuId: string;
  /** Actions, in order. */
  readonly actions: readonly MenuAction[];
  /** Which edge the menu grows from. Defaults to the start edge. */
  readonly align?: MenuAlign;
}

/** Mutable DOM handles shared by the open menu. */
interface MenuRefs {
  button: HTMLButtonElement | undefined;
  menu: HTMLDivElement | undefined;
}

function focusItem(menu: HTMLElement | undefined, index: number): void {
  if (menu === undefined) {
    return;
  }
  const item = itemAt([...menu.querySelectorAll("[role='menuitem']")], index);
  if (item instanceof HTMLElement) {
    item.focus();
  }
}

function onMenuKey(
  event: KeyboardEvent,
  count: number,
  close: () => void,
  menu: HTMLElement | undefined,
): void {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
    return;
  }
  if (event.key === "Tab") {
    close();
    return;
  }
  const items = menu === undefined ? [] : [...menu.querySelectorAll("[role='menuitem']")];
  const current = items.findIndex((item) => item === document.activeElement);
  const next = nextRovingIndex(Math.max(current, 0), count, event.key);
  if (next === undefined) {
    return;
  }
  event.preventDefault();
  focusItem(menu, next);
}

/** Where a menu goes, in viewport pixels (FX-01). */
export interface MenuPlacement {
  readonly left: number;
  readonly top: number;
  /** Set when the menu is taller than the window: it scrolls inside. */
  readonly maxHeight: number | undefined;
}

/** A rectangle in viewport coordinates. */
export interface MenuRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** A width and a height in pixels. */
export interface MenuSize {
  readonly width: number;
  readonly height: number;
}

/** The measured boxes {@link placeMenuBox} needs. */
export interface MenuBoxes {
  readonly button: MenuRect;
  /** The rendered size of the menu. */
  readonly menu: MenuSize;
  readonly viewport: MenuSize;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(value, Math.max(low, high)));
}

/**
 * Places a menu inside the window on both axes (FX-01): below the button unless it would cross the
 * bottom edge, then above it; if it fits neither, at the window edge and scrolling inside.
 *
 * @param boxes - Button, menu (rendered size) and viewport.
 * @param align - Which edge of the button the menu grows from.
 * @returns The fixed coordinates and, for a menu taller than the window, a maximum height.
 */
export function placeMenuBox(boxes: MenuBoxes, align: MenuAlign): MenuPlacement {
  const { button, menu, viewport } = boxes;
  const wanted = align === "end" ? button.right - menu.width : button.left;
  const left = clamp(wanted, 0, viewport.width - menu.width);
  if (menu.height > viewport.height) {
    return { left, top: 0, maxHeight: viewport.height };
  }
  if (button.bottom + menu.height <= viewport.height) {
    return { left, top: button.bottom, maxHeight: undefined };
  }
  if (button.top - menu.height >= 0) {
    return { left, top: button.top - menu.height, maxHeight: undefined };
  }
  return {
    left,
    top: clamp(button.bottom, 0, viewport.height - menu.height),
    maxHeight: undefined,
  };
}

function placeMenu(button: HTMLElement, menu: HTMLElement, align: MenuAlign): void {
  const rect = button.getBoundingClientRect();
  const placement = placeMenuBox(
    {
      button: rect,
      menu: { width: menu.offsetWidth, height: menu.offsetHeight },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    },
    align,
  );
  menu.style.top = `${placement.top.toString()}px`;
  menu.style.left = `${placement.left.toString()}px`;
  menu.style.maxHeight =
    placement.maxHeight === undefined ? "" : `${placement.maxHeight.toString()}px`;
}

function listenOutside(isInside: (target: Node) => boolean, close: () => void): () => void {
  const onPointer = (event: PointerEvent): void => {
    const target = event.target;
    if (!(target instanceof Node) || isInside(target)) {
      return;
    }
    close();
  };
  document.addEventListener("pointerdown", onPointer);
  return (): void => {
    document.removeEventListener("pointerdown", onPointer);
  };
}

function bindOpenMenu(
  element: HTMLDivElement,
  refs: MenuRefs,
  align: MenuAlign,
  stillOpen: () => boolean,
): void {
  refs.menu = element;
  // The ref runs before the menu is in the document and has its size: place it in a microtask,
  // which runs before the next paint (FX-01).
  void Promise.resolve().then(() => {
    if (!stillOpen()) {
      return;
    }
    if (refs.button !== undefined) {
      placeMenu(refs.button, element, align);
    }
    focusItem(element, 0);
  });
}

/** Props of the open menu list. */
interface MenuListProps {
  readonly menuId: string;
  readonly actions: readonly MenuAction[];
  readonly close: () => void;
  readonly onMenu: (element: HTMLDivElement) => void;
  readonly onKey: (event: KeyboardEvent) => void;
}

const MenuList: Component<MenuListProps> = (props) => {
  return (
    <div
      ref={(element) => {
        props.onMenu(element);
      }}
      id={props.menuId}
      class={styles["menu"]}
      role="menu"
      onKeyDown={(event) => {
        props.onKey(event);
      }}
    >
      <For each={props.actions}>
        {(action) => (
          <>
            <Show when={action.separatorBefore === true}>
              <div class={styles["separator"]} role="separator" />
            </Show>
            <button
              type="button"
              class={styles["item"]}
              data-tone={action.tone}
              disabled={action.disabled === true}
              aria-label={action.accessibleName}
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                // Close first: focus goes back to the button, so a dialog that the action opens
                // remembers the button, not this item, as its opener.
                props.close();
                action.onSelect();
              }}
            >
              <span class={styles["itemLabel"]}>{action.label}</span>
              <Show when={action.hint}>
                {(hint) => <span class={styles["itemHint"]}>{hint()}</span>}
              </Show>
            </button>
          </>
        )}
      </For>
    </div>
  );
};

/**
 * A menu button. The menu is `position: fixed` from the anchor so ancestors
 * with `overflow: hidden` cannot clip it. Escape and a click outside
 * close it; arrow keys keep working.
 */
export const MenuButton: Component<MenuButtonProps> = (props) => {
  const [open, setOpen] = createSignal(false);
  const refs: MenuRefs = { button: undefined, menu: undefined };
  const close = (): void => {
    refs.button?.focus();
    setOpen(false);
  };
  createEffect(() => {
    if (!open()) {
      return;
    }
    onCleanup(
      listenOutside((target) => {
        return refs.button?.contains(target) === true || refs.menu?.contains(target) === true;
      }, close),
    );
  });
  return (
    <div class={styles["wrap"]}>
      <button
        ref={(element) => {
          refs.button = element;
        }}
        type="button"
        class={styles["button"]}
        aria-label={props.label}
        aria-haspopup="menu"
        aria-expanded={open()}
        aria-controls={props.menuId}
        onClick={() => {
          setOpen((wasOpen) => !wasOpen);
        }}
      >
        {props.text ?? props.label}
      </button>
      <Show when={open()}>
        <MenuList
          menuId={props.menuId}
          actions={props.actions}
          close={close}
          onKey={(event) => {
            event.stopPropagation();
            onMenuKey(event, props.actions.length, close, refs.menu);
          }}
          onMenu={(element) => {
            bindOpenMenu(element, refs, props.align ?? "start", open);
          }}
        />
      </Show>
    </div>
  );
};
