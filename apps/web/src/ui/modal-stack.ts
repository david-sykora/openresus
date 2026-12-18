/**
 * The open dialogs and sheets of the page (CR-05). A surface lives in a layer of its own outside
 * the page, so this module does what the browser's modal dialog would: Escape closes the top
 * surface, Tab cycles through the top surface only, and the page under the scrim (header,
 * navigation, content, log and dock) is inert.
 */

/** One open surface. */
export interface ModalEntry {
  /** The scrim layer that holds the surface. */
  readonly layer: HTMLElement;
  /** The dialog or sheet itself. */
  readonly surface: HTMLElement;
  /** Asks the owner to close the surface; the owner decides whether it does. */
  readonly close: () => void;
}

/** An element with this attribute (a part of the page) is inert while a dialog is open. */
const INERT_SELECTOR = "[data-modal-inert]";
const FOCUSABLE_SELECTOR =
  'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]';

const stack: ModalEntry[] = [];

function setInert(element: Element, inert: boolean): void {
  if (inert) {
    element.setAttribute("inert", "");
  } else {
    element.removeAttribute("inert");
  }
}

/** Marks everything under the top surface inert: the marked page parts and every lower surface. */
function syncInert(): void {
  for (const element of document.querySelectorAll(INERT_SELECTOR)) {
    setInert(element, stack.length > 0);
  }
  stack.forEach((entry, index) => {
    setInert(entry.layer, index < stack.length - 1);
  });
}

function tabbable(element: HTMLElement): boolean {
  if (element.hasAttribute("disabled") || element.getAttribute("tabindex") === "-1") {
    return false;
  }
  if (element.closest("[inert], [hidden]") !== null) {
    return false;
  }
  // jsdom has no layout and no checkVisibility; every element there counts as visible.
  return typeof element.checkVisibility !== "function" || element.checkVisibility();
}

function tabbablesIn(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(tabbable);
}

function cycleFocus(top: ModalEntry, event: KeyboardEvent): void {
  const targets = tabbablesIn(top.surface);
  if (targets.length === 0) {
    return;
  }
  const index = targets.findIndex((target) => target === document.activeElement);
  const last = targets.length - 1;
  let next = event.shiftKey ? last : 0;
  if (index >= 0) {
    next = (index + (event.shiftKey ? -1 : 1) + targets.length) % targets.length;
  }
  event.preventDefault();
  targets.at(next)?.focus();
}

function onKeyDown(event: KeyboardEvent): void {
  const top = stack.at(-1);
  if (top === undefined) {
    return;
  }
  if (event.key === "Escape" && !event.defaultPrevented) {
    event.preventDefault();
    top.close();
    return;
  }
  if (event.key === "Tab") {
    cycleFocus(top, event);
  }
}

/**
 * Adds an open surface on top of the stack.
 *
 * @param entry - The surface.
 * @returns The function that removes it again.
 */
export function registerModal(entry: ModalEntry): () => void {
  stack.push(entry);
  if (stack.length === 1) {
    document.addEventListener("keydown", onKeyDown);
  }
  syncInert();
  return (): void => {
    const index = stack.indexOf(entry);
    if (index >= 0) {
      stack.splice(index, 1);
    }
    if (stack.length === 0) {
      document.removeEventListener("keydown", onKeyDown);
    }
    syncInert();
  };
}

/**
 * Asks every open surface to close, the top one first. A surface that keeps itself open
 * (a question about unsaved work) stays in the stack.
 *
 * @returns `true` when no surface is open any more, so the caller may open its own.
 */
export function closeOpenModals(): boolean {
  for (const entry of [...stack].reverse()) {
    entry.close();
  }
  return stack.length === 0;
}
