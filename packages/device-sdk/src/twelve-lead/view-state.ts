import { createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js";

import type { ReportId } from "@openresus/protocol";

import type { TwelveLeadOpenRequest } from "../contract/contract-types.js";
import type { TwelveLeadEntry } from "./RecordsButton.js";
import type { Accessor } from "solid-js";

/** What the view reads from its owner, as functions so they stay reactive. */
export interface ViewSources {
  /** The records of the page with their numbers. */
  readonly entries: () => readonly TwelveLeadEntry[];
  /** The device's latest open request. */
  readonly openRequest: () => TwelveLeadOpenRequest | undefined;
  /** Whether the list starts open. */
  readonly initialListOpen: boolean;
}

/** The state of the view and what changes it. */
export interface ViewState {
  /** Whether the list is open. */
  readonly listOpen: Accessor<boolean>;
  /** The entry the sheet shows; `undefined` while no sheet is open. */
  readonly openEntry: Accessor<TwelveLeadEntry | undefined>;
  /** Opens or closes the list. */
  readonly toggleList: () => void;
  /** Shows a record in the sheet and closes the list. */
  readonly openRecord: (id: ReportId) => void;
  /** Closes the sheet. */
  readonly closeSheet: () => void;
  /** Gives the records button to the state, so it can take the focus back. */
  readonly setButton: (element: HTMLButtonElement) => void;
  /** Gives the layer of the view to the state, so it can keep the keyboard focus inside the open sheet or list. */
  readonly setLayer: (element: HTMLElement) => void;
}

/** The element after (or, going back, before) the active one in a ring of elements; the first or last when none is active. */
function nextInRing(
  items: readonly HTMLElement[],
  active: Element | null,
  backwards: boolean,
): HTMLElement | undefined {
  const index = items.findIndex((item) => item === active);
  if (index === -1) {
    return backwards ? items.at(-1) : items.at(0);
  }
  return items.at((index + (backwards ? -1 : 1)) % items.length);
}

/** Whether two requests ask for the same record with the same `seq`: a new object with equal fields is not a new request. */
function isSameRequest(
  handled: TwelveLeadOpenRequest | undefined,
  request: TwelveLeadOpenRequest,
): boolean {
  return handled?.recordId === request.recordId && handled.seq === request.seq;
}

/** What the keyboard handling of the view reads and does. */
interface KeyTargets {
  readonly sheetOpen: Accessor<boolean>;
  readonly listOpen: Accessor<boolean>;
  readonly layer: () => HTMLElement | undefined;
  readonly closeSheet: () => void;
  readonly closeList: () => void;
}

/** Keeps Tab and Shift+Tab on the controls of the open sheet, or of the button and the list. */
function keepFocusInside(event: KeyboardEvent, targets: KeyTargets): void {
  const layer = targets.layer();
  const sheet = layer?.querySelector<HTMLElement>("[role='dialog']") ?? undefined;
  let scope = targets.listOpen() ? layer : undefined;
  if (targets.sheetOpen()) {
    scope = sheet;
  }
  if (scope === undefined) {
    return;
  }
  event.preventDefault();
  nextInRing(
    Array.from(scope.querySelectorAll<HTMLElement>("button")),
    document.activeElement,
    event.shiftKey,
  )?.focus();
}

/** Escape closes the sheet, or the list when no sheet is open, unless a device control already took the key. */
function closeOnEscape(event: KeyboardEvent, targets: KeyTargets): void {
  // A device control that took the Escape (it maps it to its Home key) keeps the view as it is.
  if (event.defaultPrevented) {
    return;
  }
  if (targets.sheetOpen()) {
    targets.closeSheet();
  } else if (targets.listOpen()) {
    targets.closeList();
  }
}

/**
 * Brings the focus back to the close button when it lands outside the open sheet. A pointer press on
 * a device key opens the sheet before the browser focuses that key (the press handler runs first),
 * so without this the focus ends on a key under the scrim and the next Escape is a device key.
 */
function keepFocusInSheet(event: FocusEvent, targets: KeyTargets): void {
  if (!targets.sheetOpen()) {
    return;
  }
  const sheet = targets.layer()?.querySelector<HTMLElement>("[role='dialog']") ?? undefined;
  if (sheet === undefined || (event.target instanceof Node && sheet.contains(event.target))) {
    return;
  }
  sheet.querySelector<HTMLElement>("button")?.focus();
}

/** Handles Escape and Tab, and the focus that leaves an open sheet, on the page while the view is mounted. */
function listenForKeys(targets: KeyTargets): void {
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      closeOnEscape(event, targets);
    } else if (event.key === "Tab") {
      keepFocusInside(event, targets);
    }
  };
  const onFocusIn = (event: FocusEvent): void => {
    keepFocusInSheet(event, targets);
  };
  onMount(() => {
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocusIn);
  });
  onCleanup(() => {
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("focusin", onFocusIn);
  });
}

/**
 * The view state of the records button, the list and the sheet (TL-11, TL-12): which record the
 * sheet shows and whether the list is open. A new open request of the device is handled once, as
 * soon as its record is on the page (the same `recordId` and `seq` is not a new request); it replaces
 * the content of an open sheet. Escape closes the sheet, or the list when no sheet is open, unless a
 * device control already handled the key (`defaultPrevented`). Tab and Shift+Tab stay on the controls
 * of the open sheet, or of the button and the list; focus that lands outside the open sheet returns to
 * its close button. Closing gives the focus back to the records button. Nothing here reaches the device.
 *
 * @param sources - The entries, the request and the initial list state.
 * @returns The state with its handlers.
 */
export function createViewState(sources: ViewSources): ViewState {
  const [listOpen, setListOpen] = createSignal(sources.initialListOpen);
  const [openId, setOpenId] = createSignal<ReportId | undefined>(undefined);
  const openEntry = createMemo(() =>
    sources.entries().find((entry) => entry.record.id === openId()),
  );
  const sheetOpen = createMemo(() => openEntry() !== undefined);
  let recordsButton: HTMLButtonElement | undefined;
  let layer: HTMLElement | undefined;
  let handled: TwelveLeadOpenRequest | undefined;

  createEffect(() => {
    const request = sources.openRequest();
    const known = sources.entries().some((entry) => entry.record.id === request?.recordId);
    if (request !== undefined && !isSameRequest(handled, request) && known) {
      handled = { recordId: request.recordId, seq: request.seq };
      setOpenId(request.recordId);
      setListOpen(false);
    }
  });
  let sheetWasOpen = false;
  createEffect(() => {
    const open = sheetOpen();
    if (sheetWasOpen && !open) {
      recordsButton?.focus();
    }
    sheetWasOpen = open;
  });
  listenForKeys({
    sheetOpen,
    listOpen,
    layer: () => layer,
    closeSheet: () => {
      setOpenId(undefined);
    },
    closeList: () => {
      setListOpen(false);
      recordsButton?.focus();
    },
  });

  return {
    listOpen,
    openEntry,
    toggleList: (): void => {
      setListOpen(!listOpen());
    },
    openRecord: (id): void => {
      setOpenId(id);
      setListOpen(false);
    },
    closeSheet: (): void => {
      setOpenId(undefined);
    },
    setButton: (element): void => {
      recordsButton = element;
    },
    setLayer: (element): void => {
      layer = element;
    },
  };
}
