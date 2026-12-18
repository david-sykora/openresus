/** A mutable holder for a DOM node. Solid ref callbacks write `current`. */
export interface ElementHolder<TElement extends HTMLElement> {
  /** The node, once the ref callback has run. */
  current: TElement | undefined;
}

/** The element that had focus before a dialog opened, so close can give it back. */
export interface FocusMemory {
  /** The opener, or absent before the first open and after focus returns. */
  current: HTMLElement | undefined;
}

/** Stores the element that has focus now as the opener of a dialog. */
export function rememberFocus(memory: FocusMemory): void {
  const active = document.activeElement;
  memory.current = active instanceof HTMLElement && active !== document.body ? active : undefined;
}

/** Moves focus back to the opener and forgets it. */
function restoreFocus(memory: FocusMemory): void {
  const opener = memory.current;
  memory.current = undefined;
  if (opener?.isConnected === true) {
    opener.focus();
  }
}

/** Focuses the first button, link or field inside `root`. */
export function focusFirstAction(root: HTMLElement): void {
  const action = root.querySelector("button, a, input, select, textarea");
  if (action instanceof HTMLElement) {
    action.focus();
  }
}

/**
 * Gives focus back to the opener when a dialog closes, however it was closed. Focus that the
 * user has already moved to another control (the bottom bar, say) stays there.
 */
export function restoreFocusAfterClose(
  surface: HTMLElement | undefined,
  memory: FocusMemory,
): void {
  const active = document.activeElement;
  const inDialog = surface?.contains(active) === true;
  if (active === null || active === document.body || inDialog) {
    restoreFocus(memory);
    return;
  }
  memory.current = undefined;
}
