import { Route, Router } from "@solidjs/router";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionCodeSchema } from "@openresus/protocol";

import { createTestServices } from "../device-host/services.test-support.js";
import { FullCatalogues } from "../i18n/catalogues.test-support.js";
import { LandingServicesContext } from "../services/services-context.js";
import { CreateSessionSection } from "./CreateSessionSection.js";
import { JoinSessionSection } from "./JoinSessionSection.js";
import { findSession, startSession } from "./start-session.js";

import type { CreateSessionResult } from "./create-session.js";
import type { JoinSessionResult } from "./join-session.js";
import type { Component } from "solid-js";

vi.mock("./start-session.js", () => ({ startSession: vi.fn(), findSession: vi.fn() }));

const startSessionMock = vi.mocked(startSession);
const findSessionMock = vi.mocked(findSession);

/** A result the test hands over when it chooses, so the section stays busy until then. */
interface PendingResult<TResult> {
  readonly promise: Promise<TResult>;
  readonly settle: (result: TResult) => void;
}

function pendingResult<TResult>(): PendingResult<TResult> {
  let settle: (result: TResult) => void = () => undefined;
  const promise = new Promise<TResult>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

function mount(section: Component): void {
  const { services } = createTestServices();
  const Section = section;
  window.history.pushState({}, "", "/");
  render(() => (
    <FullCatalogues>
      <LandingServicesContext.Provider value={services}>
        <Router>
          <Route path="/" component={() => <Section />} />
        </Router>
      </LandingServicesContext.Provider>
    </FullCatalogues>
  ));
}

beforeEach(() => {
  startSessionMock.mockReset();
  findSessionMock.mockReset();
});

afterEach(cleanup);

describe("actions of the landing page", () => {
  it("LL-09 LB-04 keeps the create button busy while its code loads, with the spinner and the busy text inside it, and allows no second click", async () => {
    const pending = pendingResult<CreateSessionResult>();
    startSessionMock.mockReturnValue(pending.promise);
    mount(CreateSessionSection);
    const button = screen.getByRole("button", { name: "New training" });
    expect(button.getAttribute("aria-busy")).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.textContent).toBe("Creating the training…");
    expect(button.querySelector("svg[data-icon='spinner']")).not.toBeNull();
    expect(screen.getByRole("status").contains(button)).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Creating the training…");
    fireEvent.click(button);
    expect(startSessionMock).toHaveBeenCalledTimes(1);
    pending.settle({ ok: false, error: "network" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The training server cannot be reached.",
    );
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(button.textContent).toBe("New training");
    expect(button.querySelector("svg")).toBeNull();
  });

  it.each([
    ["rateLimited", "Too many trainings were started. Wait a moment and try again."],
    ["network", "The training server cannot be reached."],
    ["rejected", "The training could not be created."],
  ] as const)(
    "LL-10 shows the %s error under New training, above the disclaimer, and removes it on the next press",
    async (error, text) => {
      const pending = pendingResult<CreateSessionResult>();
      startSessionMock.mockResolvedValueOnce({ ok: false, error });
      startSessionMock.mockReturnValueOnce(pending.promise);
      mount(CreateSessionSection);
      const button = screen.getByRole("button", { name: "New training" });
      fireEvent.click(button);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toBe(text);
      expect(alert.querySelector("svg[data-icon='alert-circle']")).not.toBeNull();
      expect(button.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      fireEvent.click(button);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(startSessionMock).toHaveBeenCalledTimes(2);
    },
  );

  it("LL-07 LB-04 keeps the connect button busy while its code loads without a change of its text, and allows no second click", async () => {
    const pending = pendingResult<JoinSessionResult>();
    findSessionMock.mockReturnValue(pending.promise);
    mount(JoinSessionSection);
    const button = screen.getByRole("button", { name: "Connect" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.textContent).toBe("Connect");
    expect(button.querySelector("svg")).toBeNull();
    fireEvent.click(button);
    expect(findSessionMock).toHaveBeenCalledTimes(1);
    pending.settle({ ok: false, error: "network" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The training server cannot be reached.",
    );
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(button.getAttribute("aria-busy")).toBeNull();
  });

  it("LL-07 never disables Connect for an empty or short code, and leaves the field editable while it looks", async () => {
    const pending = pendingResult<JoinSessionResult>();
    findSessionMock.mockReturnValue(pending.promise);
    mount(JoinSessionSection);
    const button = screen.getByRole("button", { name: "Connect" });
    expect(button.hasAttribute("disabled")).toBe(false);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    fireEvent.input(field, { target: { value: "ab" } });
    expect(button.hasAttribute("disabled")).toBe(false);
    fireEvent.click(button);
    expect(field.hasAttribute("disabled")).toBe(false);
    fireEvent.input(field, { target: { value: "abc" } });
    expect(field.value).toBe("ABC");
    pending.settle({ ok: false, error: "invalidCode" });
    await screen.findByRole("alert");
  });

  it.each([
    ["invalidCode", "This is not a valid training code."],
    ["notFound", "No training with this code exists."],
    ["ended", "This training has ended."],
    ["rateLimited", "Too many attempts. Wait a moment and try again."],
    ["network", "The training server cannot be reached."],
  ] as const)(
    "LL-08 shows the %s error directly under the field row, marks the field invalid and keeps the code",
    async (error, text) => {
      findSessionMock.mockResolvedValue({ ok: false, error });
      mount(JoinSessionSection);
      const field = screen.getByLabelText<HTMLInputElement>("Training code");
      expect(field.getAttribute("aria-invalid")).toBe("false");
      expect(field.hasAttribute("aria-describedby")).toBe(false);
      fireEvent.input(field, { target: { value: "ab3k9q" } });
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toBe(text);
      expect(alert.querySelector("svg[data-icon='alert-circle']")).not.toBeNull();
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(field.getAttribute("aria-describedby")).toBe(alert.id);
      expect(field.value).toBe("AB3K9Q");
      expect(field.closest("div")?.parentElement?.nextElementSibling).toBe(alert);
    },
  );

  it("LL-08 removes the error line when the code is edited, and on the next submit", async () => {
    const pending = pendingResult<JoinSessionResult>();
    findSessionMock.mockResolvedValueOnce({ ok: false, error: "notFound" });
    findSessionMock.mockReturnValueOnce(pending.promise);
    mount(JoinSessionSection);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    fireEvent.input(field, { target: { value: "ab3k9q" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    await screen.findByRole("alert");
    fireEvent.input(field, { target: { value: "ab3k9r" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field.getAttribute("aria-invalid")).toBe("false");
    findSessionMock.mockResolvedValueOnce({ ok: false, error: "ended" });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(screen.queryByRole("alert")).toBeNull();
    pending.settle({ ok: false, error: "notFound" });
    await screen.findByRole("alert");
  });

  it("LL-06 sets the attributes of the code field and no maxlength", () => {
    mount(JoinSessionSection);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    expect(field.getAttribute("autocapitalize")).toBe("characters");
    expect(field.getAttribute("autocomplete")).toBe("off");
    expect(field.getAttribute("autocorrect")).toBe("off");
    expect(field.getAttribute("spellcheck")).toBe("false");
    expect(field.getAttribute("enterkeyhint")).toBe("go");
    expect(field.getAttribute("inputmode")).toBe("text");
    expect(field.hasAttribute("maxlength")).toBe(false);
    expect(field.hasAttribute("placeholder")).toBe(false);
    expect(field.className).toContain("code");
  });

  it("LL-06 LB-04 asks for the code that is typed in the field", async () => {
    findSessionMock.mockResolvedValue({ ok: false, error: "invalidCode" });
    mount(JoinSessionSection);
    fireEvent.input(screen.getByLabelText("Training code"), { target: { value: "ab3k9q" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This is not a valid training code.",
    );
    expect(findSessionMock.mock.calls[0]?.[1]).toBe("AB3K9Q");
  });

  it("LL-06 LN-28 keeps a device link in the field, complete and upper-cased, and a code cut at six characters", () => {
    mount(JoinSessionSection);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    fireEvent.input(field, { target: { value: "http://10.42.0.1/d/ab3k9q/monitor-b8" } });
    expect(field.value).toBe("HTTP://10.42.0.1/D/AB3K9Q/MONITOR-B8");
    fireEvent.input(field, { target: { value: "ab3k9qxyz" } });
    expect(field.value).toBe("AB3K9Q");
    fireEvent.input(field, { target: { value: "AB3K9QX" } });
    expect(field.value).toBe("AB3K9Q");
  });

  it("LN-30 Enter with a device link replaces the text with the code before the lookup and opens the device picker", async () => {
    const pending = pendingResult<JoinSessionResult>();
    findSessionMock.mockImplementation((_services, _raw, onCode) => {
      onCode?.("AB3K9Q");
      return pending.promise;
    });
    mount(JoinSessionSection);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    fireEvent.input(field, { target: { value: "http://10.42.0.1/d/ab3k9q/monitor-b8/" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(findSessionMock).toHaveBeenCalledTimes(1);
    expect(findSessionMock.mock.calls[0]?.[1]).toBe("HTTP://10.42.0.1/D/AB3K9Q/MONITOR-B8/");
    expect(field.value).toBe("AB3K9Q");
    pending.settle({ ok: true, code: SessionCodeSchema.parse("AB3K9Q") });
    await vi.waitFor(() => {
      expect(window.location.pathname).toBe("/d/AB3K9Q");
    });
  });

  it("LN-30 shows the code of a link when the lookup then fails, and sends one request at a time", async () => {
    const pending = pendingResult<JoinSessionResult>();
    findSessionMock.mockImplementation((_services, _raw, onCode) => {
      onCode?.("AB3K9Q");
      return pending.promise;
    });
    mount(JoinSessionSection);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    fireEvent.input(field, { target: { value: "http://h/d/AB3K9Q" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    fireEvent.keyDown(field, { key: "Enter" });
    expect(findSessionMock).toHaveBeenCalledTimes(1);
    pending.settle({ ok: false, error: "notFound" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No training with this code exists.",
    );
    expect(field.value).toBe("AB3K9Q");
  });

  it("LN-30 leaves a link without a code as typed and shows the invalid code message", async () => {
    findSessionMock.mockResolvedValue({ ok: false, error: "invalidCode" });
    mount(JoinSessionSection);
    const field = screen.getByLabelText<HTMLInputElement>("Training code");
    fireEvent.input(field, { target: { value: "http://h/d/AB3K9" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect((await screen.findByRole("alert")).textContent).toBe(
      "This is not a valid training code.",
    );
    expect(field.value).toBe("HTTP://H/D/AB3K9");
  });
});
