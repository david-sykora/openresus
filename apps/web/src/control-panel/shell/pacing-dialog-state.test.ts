import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { registerModal } from "../../ui/modal-stack.js";
import { createPacingDialogState, showPacingDialog } from "./pacing-dialog-state.js";

describe("Pacing dialog state (MX-33, MX-34)", () => {
  it("MX-33 starts closed and keeps what it is told", () => {
    createRoot((dispose) => {
      const state = createPacingDialogState();
      expect(state.open()).toBe(false);

      state.setOpen(true);
      expect(state.open()).toBe(true);
      state.setOpen(false);
      expect(state.open()).toBe(false);
      dispose();
    });
  });

  it("MX-34 PS-03 a tap on the chip opens the dialog", () => {
    createRoot((dispose) => {
      const state = createPacingDialogState();

      showPacingDialog(state);

      expect(state.open()).toBe(true);
      dispose();
    });
  });

  it("MX-34 PS-03 a tap does nothing while an open surface refuses to close", () => {
    createRoot((dispose) => {
      const state = createPacingDialogState();
      const layer = document.createElement("div");
      const unregister = registerModal({ layer, surface: layer, close: () => undefined });

      showPacingDialog(state);

      expect(state.open()).toBe(false);
      unregister();
      dispose();
    });
  });

  it("MX-34 PS-03 a tap closes an open surface that agrees to close, then opens the dialog", () => {
    createRoot((dispose) => {
      const state = createPacingDialogState();
      const layer = document.createElement("div");
      let unregister: () => void = () => undefined;
      unregister = registerModal({
        layer,
        surface: layer,
        close: () => {
          unregister();
        },
      });

      showPacingDialog(state);

      expect(state.open()).toBe(true);
      dispose();
    });
  });
});
