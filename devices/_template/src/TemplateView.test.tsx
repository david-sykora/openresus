import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { createTestHost } from "./host.test-support.js";
import { deviceLayout } from "./layout.generated.js";
import { createTemplateRuntime } from "./runtime.js";
import { factoryProfile } from "./setup-profile.js";
import { TemplateView } from "./TemplateView.js";

import type { TemplateRuntime } from "./runtime.js";

const i18n = createTranslator({ locale: "en", catalogues });
const runtimes: TemplateRuntime[] = [];

afterEach(() => {
  cleanup();
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

function renderView(): ReturnType<typeof render> {
  const runtime = createTemplateRuntime(createTestHost(factoryProfile).context);
  runtimes.push(runtime);
  return render(() => <TemplateView runtime={runtime} i18n={i18n} />);
}

describe("TemplateView", () => {
  it("shows one hotspot named after its layout element at the layout position", () => {
    const view = renderView();
    const hotspot = view.getByRole("button", { name: "Hotspot power_button_outline" });
    const { x, y, width, height } = deviceLayout.elements.power_button_outline;
    expect(hotspot.getAttribute("data-element-id")).toBe("power_button_outline");
    expect(hotspot).toHaveProperty("style.left", `${String(x)}px`);
    expect(hotspot).toHaveProperty("style.top", `${String(y)}px`);
    expect(hotspot).toHaveProperty("style.width", `${String(width)}px`);
    expect(hotspot).toHaveProperty("style.height", `${String(height)}px`);
  });

  it("shows the screen on a sub-stage that follows the machine", () => {
    const view = renderView();
    expect(view.getByTestId("sub-stage")).toBeTruthy();
    const screen = view.getByTestId("template-screen");
    expect(screen.getAttribute("data-powered")).toBe("false");
    fireEvent.click(view.getByRole("button", { name: "Hotspot power_button_outline" }));
    expect(screen.getAttribute("data-powered")).toBe("true");
    fireEvent.click(view.getByRole("button", { name: "Hotspot power_button_outline" }));
    expect(screen.getAttribute("data-powered")).toBe("false");
  });
});
