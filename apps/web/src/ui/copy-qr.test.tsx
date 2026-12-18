import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createTestServices } from "../device-host/services.test-support.js";
import { renderWithCatalogues } from "../i18n/catalogues.test-support.js";
import { createLandingServices } from "../services/browser-landing-services.js";
import { ServicesContext } from "../services/services-context.js";
import { CopyButton } from "./CopyButton.js";
import { CopyField } from "./CopyField.js";
import { Toast } from "./LiveRegion.js";
import { qrMatrix } from "./qr-matrix.js";
import { QrCode } from "./QrCode.js";

import type { AppServices } from "../services/app-services.js";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(document, "execCommand");
});

function renderCopy(services: AppServices): void {
  renderWithCatalogues(() => (
    <ServicesContext.Provider value={services}>
      <CopyField id="code" label="Training code" value="AAAAAA" />
    </ServicesContext.Provider>
  ));
}

describe("copy and QR", () => {
  it("copies the read-only text and announces it", async () => {
    const test = createTestServices();
    const writes: string[] = [];
    const services: AppServices = {
      ...test.services,
      writeClipboard: (text: string): Promise<void> => {
        writes.push(text);
        return Promise.resolve();
      },
    };
    renderCopy(services);
    expect(screen.getByLabelText("Training code").getAttribute("readonly")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByText("Copied")).toBeTruthy();
    expect(writes).toEqual(["AAAAAA"]);
  });

  it("announces a refused clipboard write", async () => {
    const test = createTestServices();
    const services: AppServices = {
      ...test.services,
      writeClipboard: (): Promise<void> => Promise.reject(new Error("denied")),
    };
    renderCopy(services);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByText("Could not copy")).toBeTruthy();
  });

  it("draws the QR symbol and shows the encoded text", () => {
    const first = qrMatrix("openresus:AAAAAA");
    const second = qrMatrix("openresus:AAAAAA");
    expect(first).toEqual(second);
    expect(first.cells.length).toBeGreaterThan(0);
    renderWithCatalogues(() => <QrCode text="openresus:AAAAAA" label="Join code" />);
    expect(screen.getByRole("img", { name: "Join code" })).toBeTruthy();
    expect(screen.getByText("openresus:AAAAAA")).toBeTruthy();
  });

  it("copies with a lone button and hands the announcement to its caller", async () => {
    const test = createTestServices();
    const writes: string[] = [];
    const messages: string[] = [];
    const services: AppServices = {
      ...test.services,
      writeClipboard: (text: string): Promise<void> => {
        writes.push(text);
        return Promise.resolve();
      },
    };
    renderWithCatalogues(() => (
      <ServicesContext.Provider value={services}>
        <CopyButton
          label="Copy link"
          value="http://host/d/AAAAAA"
          variant="raised"
          onMessage={(message) => messages.push(message)}
        />
      </ServicesContext.Provider>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    await vi.waitFor(() => {
      expect(messages).toEqual(["", "Copied"]);
    });
    expect(writes).toEqual(["http://host/d/AAAAAA"]);
  });

  it("leaves the encoded text to the caller when it shows the text itself", () => {
    renderWithCatalogues(() => (
      <QrCode text="openresus:AAAAAA" label="Join code" showText={false} />
    ));
    expect(screen.getByRole("img", { name: "Join code" })).toBeTruthy();
    expect(screen.queryByText("openresus:AAAAAA")).toBeNull();
  });

  it("SX-57 draws the symbol at 128 px by default, 160 px as medium and 200 px as large", () => {
    renderWithCatalogues(() => (
      <>
        <QrCode text="a" label="default" showText={false} />
        <QrCode text="b" label="medium" size="medium" showText={false} />
        <QrCode text="c" label="large" size="large" showText={false} />
      </>
    ));
    const classOf = (name: string): string =>
      screen.getByRole("img", { name }).getAttribute("class") ?? "";
    expect(classOf("default")).not.toMatch(/medium|large/u);
    expect(classOf("medium")).toContain("medium");
    expect(classOf("large")).toContain("large");
  });

  it("announces a toast", () => {
    renderWithCatalogues(() => <Toast message="Saved" />);
    expect(screen.getByRole("status").textContent).toBe("Saved");
  });

  it("a copy button on a page without the clipboard API gives the existing feedback and does not throw", async () => {
    Reflect.deleteProperty(navigator, "clipboard");
    const test = createTestServices();
    const services: AppServices = {
      ...test.services,
      writeClipboard: createLandingServices().writeClipboard,
    };
    const messages: string[] = [];
    renderWithCatalogues(() => (
      <ServicesContext.Provider value={services}>
        <CopyButton
          label="Copy link"
          value="http://host/d/AAAAAA"
          variant="raised"
          onMessage={(message) => messages.push(message)}
        />
      </ServicesContext.Provider>
    ));
    const button = screen.getByRole("button", { name: "Copy link" });

    // Neither the clipboard API nor the copy command: the existing failure text, no new look.
    expect(() => fireEvent.click(button)).not.toThrow();
    await vi.waitFor(() => {
      expect(messages).toEqual(["", "Could not copy"]);
    });

    // The copy command works: the existing success text.
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => true });
    messages.length = 0;
    fireEvent.click(button);
    await vi.waitFor(() => {
      expect(messages).toEqual(["", "Copied"]);
    });
  });
});
