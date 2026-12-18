import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { createFakeClock } from "@openresus/kernel";
import { InstructorCommandSchema } from "@openresus/protocol";

import { createTestServices } from "../../device-host/services.test-support.js";
import { deviceRegistry } from "../../devices/registry.js";
import { TranslatorContext } from "../../i18n/translator-context.js";
import { ServicesContext } from "../../services/services-context.js";
import { ToastHost } from "../../ui/Toast.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { ToastsContext, createToasts, useToasts } from "./toast-store.js";
import { useRefusalToasts } from "./use-refusal-toasts.js";

import type { FakeClient } from "../client/fake-instructor-client.test-support.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

interface Mounted {
  readonly fake: FakeClient;
  readonly advance: (ms: number) => void;
  readonly unmount: () => void;
}

/** The hook and the host of the toast on a fake client; the clock of the host is the clock of the services. */
function mount(): Mounted {
  const base = createTestServices({ devices: deviceRegistry });
  const fake = createFakeInstructorClient({ clock: createFakeClock(), startedAtMs: 0 });
  const translator = createTranslator({ locale: "en", catalogues });
  const Watcher: Component = () => {
    useRefusalToasts(fake.client);
    const toasts = useToasts();
    return <ToastHost toast={toasts.current()} clock={base.clock} closeLabel="Close message" />;
  };
  const rendered = render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={base.services}>
        <ToastsContext.Provider value={createToasts()}>
          <Watcher />
        </ToastsContext.Provider>
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  return {
    fake,
    advance: (ms: number): void => {
      base.clock.advanceBy(ms);
    },
    unmount: rendered.unmount,
  };
}

const REFUSED = { ok: false, error: "conflict" } as const;

describe("MX-84 the toast of a refused command", () => {
  it("MX-84 shows a danger alert with the general words for a refused command", async () => {
    const { fake } = mount();
    fake.outcome = REFUSED;
    await fake.client.send(InstructorCommandSchema.parse({ type: "recordAnalysis" }));
    const toast = await screen.findByRole("alert");
    expect(toast.textContent).toContain("The training refused the change.");
    expect(toast.getAttribute("data-tone")).toBe("danger");
  });

  it("MX-84 shows no toast for an accepted command", async () => {
    const { fake } = mount();
    await fake.client.send(InstructorCommandSchema.parse({ type: "recordAnalysis" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("MX-84 shows the reason of the scenario for a refused command of the scenario", async () => {
    const { fake } = mount();
    fake.outcome = { ok: false, error: "conflict", message: "notPending" };
    await fake.client.send(InstructorCommandSchema.parse({ type: "confirmTransition" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Nothing is waiting to be confirmed or cancelled.",
    );
  });

  it("MX-84 shows one toast at a time: a newer refusal replaces the shown one", async () => {
    const { fake } = mount();
    fake.outcome = REFUSED;
    await fake.client.send(InstructorCommandSchema.parse({ type: "recordAnalysis" }));
    fake.outcome = { ok: false, error: "conflict", message: "scenarioEnded" };
    await fake.client.send(InstructorCommandSchema.parse({ type: "endScenario" }));
    const alerts = await screen.findAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.textContent).toContain("The scenario has already ended.");
  });

  it.each([
    [4_999, true],
    [5_000, false],
    [5_001, false],
  ] as const)(
    "MX-84 closes the toast after 5 s of the injected clock: at %s ms it is shown: %s",
    async (ms, shown) => {
      const { fake, advance } = mount();
      fake.outcome = REFUSED;
      await fake.client.send(InstructorCommandSchema.parse({ type: "recordAnalysis" }));
      await screen.findByRole("alert");
      advance(ms);
      expect(screen.queryByRole("alert") !== null).toBe(shown);
    },
  );

  it("MX-84 closes the toast with its × button", async () => {
    const { fake } = mount();
    fake.outcome = REFUSED;
    await fake.client.send(InstructorCommandSchema.parse({ type: "recordAnalysis" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Close message" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("MX-88 shows the toast for a command that was not sent because the panel is not joined", async () => {
    const { fake } = mount();
    fake.outcome = { ok: false, error: "unavailable" };
    await fake.client.send(InstructorCommandSchema.parse({ type: "pauseRun" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The panel is not connected to the server.",
    );
  });

  it("MX-84 stops listening when the run screen is gone", async () => {
    const { fake, unmount } = mount();
    unmount();
    fake.outcome = REFUSED;
    await fake.client.send(InstructorCommandSchema.parse({ type: "recordAnalysis" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
