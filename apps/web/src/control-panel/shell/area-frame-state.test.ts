import { createRoot, createSignal } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import { createAreaFrame } from "./area-frame-state.js";
import { createNavigationGuard } from "./navigation-guard.js";

import type { AreaFrameState, EditorSwitch } from "./area-frame-state.js";
import type { NavigationGuard } from "./navigation-guard.js";

/** The editor switch of a device state: open or closed, as the device state keeps it. */
function editorSwitch(): EditorSwitch {
  const [editing, setEditing] = createSignal(false);
  return {
    editing,
    openEditor: (): void => {
      setEditing(true);
    },
    closeEditor: (): void => {
      setEditing(false);
    },
  };
}

/** A frame and its editor switch. */
interface FrameHandles {
  readonly frame: AreaFrameState;
  readonly device: EditorSwitch;
}

/** A frame on its own root, so the signals have an owner. */
function frameOf(guard: NavigationGuard): FrameHandles {
  return createRoot(() => {
    const device = editorSwitch();
    return { frame: createAreaFrame(device, guard), device };
  });
}

describe("MX-94 the state of the frame", () => {
  it("MX-94 shows nothing at first, the debriefing after showDebriefing and the screen after back", () => {
    const { frame } = frameOf(createNavigationGuard());
    expect(frame.kind()).toBeUndefined();
    frame.showDebriefing();
    expect(frame.kind()).toBe("debriefing");
    frame.back();
    expect(frame.kind()).toBeUndefined();
  });

  it("MX-94 shows the settings editor while the device state says it is open, and the editor wins over the debriefing", () => {
    const { frame, device } = frameOf(createNavigationGuard());
    frame.showDebriefing();
    frame.showSettings();
    expect(frame.kind()).toBe("settings");
    expect(device.editing()).toBe(true);
    // The debriefing was replaced, not stacked: it does not come back after the editor.
    frame.back();
    expect(frame.kind()).toBeUndefined();
    expect(device.editing()).toBe(false);
  });

  it("MX-94 closes the editor when the debriefing replaces it", () => {
    const { frame, device } = frameOf(createNavigationGuard());
    frame.showSettings();
    expect(frame.kind()).toBe("settings");
    frame.showDebriefing();
    expect(device.editing()).toBe(false);
    expect(frame.kind()).toBe("debriefing");
  });

  it("ST-05 MX-94 does not ask again for the settings editor that is already shown, and goes on for another one", () => {
    const guard = createNavigationGuard();
    const request = vi.spyOn(guard, "request");
    const { frame, device } = frameOf(guard);
    frame.showSettings();
    request.mockClear();
    frame.showSettings();
    expect(request).not.toHaveBeenCalled();
    expect(frame.kind()).toBe("settings");
    // Another monitor was made the controlled one: the switch no longer says "editing", so the request is asked.
    device.closeEditor();
    frame.showSettings();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("MX-94 remembers the control that had the focus when the frame opened, and only the first time", () => {
    const { frame } = frameOf(createNavigationGuard());
    const button = document.createElement("button");
    const other = document.createElement("button");
    document.body.append(button, other);
    button.focus();
    frame.showDebriefing();
    expect(frame.opener()).toBe(button);
    other.focus();
    frame.showSettings();
    expect(frame.opener()).toBe(button);
    frame.back();
    other.blur();
    frame.showDebriefing();
    expect(frame.opener()).toBeUndefined();
    button.remove();
    other.remove();
  });

  it("MX-94 closes the frame when the device state closes the editor by itself (ST-06)", () => {
    const { frame, device } = frameOf(createNavigationGuard());
    frame.showSettings();
    device.closeEditor();
    expect(frame.kind()).toBeUndefined();
  });

  it("MX-94 does not ask again for the debriefing that is already shown", () => {
    const guard = createNavigationGuard();
    const request = vi.spyOn(guard, "request");
    const { frame } = frameOf(guard);
    frame.showDebriefing();
    request.mockClear();
    frame.showDebriefing();
    expect(request).not.toHaveBeenCalled();
    expect(frame.kind()).toBe("debriefing");
  });

  it("ST-05 MX-94 waits for an editor that holds unsaved work before every change and goes on after its answer", () => {
    const guard = createNavigationGuard();
    const held: (() => void)[] = [];
    guard.register((proceed) => {
      held.push(proceed);
      return true;
    });
    const { frame } = frameOf(guard);
    frame.showDebriefing();
    expect(frame.kind()).toBeUndefined();
    held.pop()?.();
    expect(frame.kind()).toBe("debriefing");
    frame.showSettings();
    expect(frame.kind()).toBe("debriefing");
    held.pop()?.();
    expect(frame.kind()).toBe("settings");
    frame.back();
    expect(frame.kind()).toBe("settings");
    held.pop()?.();
    expect(frame.kind()).toBeUndefined();
  });
});
