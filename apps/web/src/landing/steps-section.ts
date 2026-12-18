import { createEffect, createSignal, onCleanup, onMount } from "solid-js";

import { useLandingServices } from "../services/services-context.js";

import type { Accessor } from "solid-js";

/** Id of the section "How it works" under the first screen (LL-42). */
export const STEPS_REGION_ID = "landing-steps-region";

/** Id of the heading of the section, which the control moves the focus to (LL-43). */
export const STEPS_HEADING_ID = "landing-steps-heading";

/** The most the first screen may wait for an idle moment before the section mounts anyway, in milliseconds (LL-44). */
export const MOUNT_IDLE_TIMEOUT_MS = 2_000;

/** The wait of a browser without idle callbacks before the section mounts, in milliseconds. */
const MOUNT_FALLBACK_DELAY_MS = 300;

/** The query that says the visitor wants no motion (LL-43). */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** The keys that scroll a page; the first of them mounts the section if it is not there yet (LL-44). */
const SCROLL_KEYS: readonly string[] = [
  "ArrowDown",
  "ArrowUp",
  "PageDown",
  "PageUp",
  "End",
  "Home",
  " ",
];

/** The idle callback API of a browser, as far as the page uses it. */
interface IdleScheduler {
  readonly request: (callback: () => void, timeoutMs: number) => number;
  readonly cancel: (handle: number) => void;
}

/** The idle scheduler of the window, or a short timer where the browser has none. */
function idleSchedulerOf(): IdleScheduler {
  const request: unknown = Reflect.get(window, "requestIdleCallback");
  const cancel: unknown = Reflect.get(window, "cancelIdleCallback");
  if (typeof request === "function" && typeof cancel === "function") {
    return {
      request: (callback: () => void, timeoutMs: number): number =>
        window.requestIdleCallback(callback, { timeout: timeoutMs }),
      cancel: (handle: number): void => {
        window.cancelIdleCallback(handle);
      },
    };
  }
  return {
    request: (callback: () => void): number => window.setTimeout(callback, MOUNT_FALLBACK_DELAY_MS),
    cancel: (handle: number): void => {
      window.clearTimeout(handle);
    },
  };
}

/** What the landing page reads from and does with the section "How it works" (LL-42..LL-44). */
export interface StepsSection {
  /** Whether the section is in the page. It stays once it is. */
  readonly mounted: Accessor<boolean>;
  /**
   * The control "How it works": mounts the section if needed, scrolls to it and moves the focus to
   * its heading (LL-43).
   */
  readonly goTo: () => void;
}

/**
 * The section under the first screen (LL-42, LL-44): it is mounted after the first screen has painted
 * (an idle callback), at once on the first wheel, touch move, scrolling key or scroll, and at once on the
 * control. Nothing is requested for it; its pictures wait for their boxes to come near the viewport.
 * The control scrolls smoothly to the section (it jumps with `prefers-reduced-motion: reduce`) and
 * then moves the focus to the heading, without scrolling again (LL-43). Call it while the page is
 * being set up, so the listeners go away with it.
 */
export function createStepsSection(): StepsSection {
  const services = useLandingServices();
  const [mounted, setMounted] = createSignal(false);
  onMount(() => {
    const idle = idleSchedulerOf();
    const reveal = (): void => {
      setMounted(true);
    };
    const handle = idle.request(reveal, MOUNT_IDLE_TIMEOUT_MS);
    const onKey = (event: KeyboardEvent): void => {
      if (SCROLL_KEYS.includes(event.key)) {
        reveal();
      }
    };
    window.addEventListener("wheel", reveal, { passive: true });
    window.addEventListener("touchmove", reveal, { passive: true });
    window.addEventListener("keydown", onKey);
    // A scroll does not bubble; the capture phase sees the scroll of the page container, so a drag of the scroll bar counts too.
    window.addEventListener("scroll", reveal, { capture: true, passive: true });
    // The triggers have no purpose once the section is there, so they go when it mounts or when the page goes (TS-71).
    let stopped = false;
    const stop = (): void => {
      if (stopped) {
        return;
      }
      stopped = true;
      idle.cancel(handle);
      window.removeEventListener("wheel", reveal);
      window.removeEventListener("touchmove", reveal);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", reveal, { capture: true });
    };
    createEffect(() => {
      if (mounted()) {
        stop();
      }
    });
    onCleanup(stop);
  });
  const goTo = (): void => {
    setMounted(true);
    const reduced = services.matchMedia(REDUCED_MOTION_QUERY).matches;
    document.getElementById(STEPS_REGION_ID)?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
    document.getElementById(STEPS_HEADING_ID)?.focus({ preventScroll: true });
  };
  return { mounted, goTo };
}
