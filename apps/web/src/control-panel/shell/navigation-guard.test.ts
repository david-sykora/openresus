import { describe, expect, it, vi } from "vitest";

import { NO_NAVIGATION_GUARD, createNavigationGuard } from "./navigation-guard.js";

import type { LeaveInterceptor } from "./navigation-guard.js";

describe("navigation guard", () => {
  it("ST-05 MX-94 runs the navigation at once when nothing holds unsaved work", () => {
    const guard = createNavigationGuard();
    const proceed = vi.fn<() => void>();
    guard.request(proceed);
    expect(proceed).toHaveBeenCalledTimes(1);
  });

  it("ST-05 MX-94 lets a registered editor take the navigation over and run it later", () => {
    const guard = createNavigationGuard();
    const held: (() => void)[] = [];
    guard.register((proceed) => {
      held.push(proceed);
      return true;
    });
    const proceed = vi.fn<() => void>();
    guard.request(proceed);
    expect(proceed).not.toHaveBeenCalled();
    held[0]?.();
    expect(proceed).toHaveBeenCalledTimes(1);
  });

  it("ST-05 MX-94 runs the navigation when the editor has nothing to lose or was removed", () => {
    const guard = createNavigationGuard();
    const remove = guard.register(() => false);
    const first = vi.fn<() => void>();
    guard.request(first);
    remove();
    const second = vi.fn<() => void>();
    guard.request(second);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("ST-05 MX-94 asks every editor that holds unsaved work, one after the other, and keeps the others when one is removed", () => {
    const guard = createNavigationGuard();
    const asked: string[] = [];
    const held: (() => void)[] = [];
    const ask =
      (name: string): LeaveInterceptor =>
      (proceed): boolean => {
        asked.push(name);
        held.push(proceed);
        return true;
      };
    guard.register(ask("settings"));
    const removeNotes = guard.register(ask("notes"));
    const proceed = vi.fn<() => void>();
    guard.request(proceed);
    expect(asked).toEqual(["settings"]);
    held[0]?.();
    expect(asked).toEqual(["settings", "notes"]);
    expect(proceed).not.toHaveBeenCalled();
    held[1]?.();
    expect(proceed).toHaveBeenCalledTimes(1);
    removeNotes();
    guard.request(proceed);
    expect(asked).toEqual(["settings", "notes", "settings"]);
  });

  it("ST-05 removes a function that was registered twice once per registration", () => {
    const guard = createNavigationGuard();
    const interceptor = vi.fn<LeaveInterceptor>(() => false);
    const removeFirst = guard.register(interceptor);
    guard.register(interceptor);
    removeFirst();
    guard.request(vi.fn<() => void>());
    expect(interceptor).toHaveBeenCalledTimes(1);
  });

  it("ST-05 has a guard for content outside the run screen that never intercepts", () => {
    const proceed = vi.fn<() => void>();
    NO_NAVIGATION_GUARD.register(() => true)();
    NO_NAVIGATION_GUARD.request(proceed);
    expect(proceed).toHaveBeenCalledTimes(1);
  });
});
