import { afterEach, describe, expect, it, vi } from "vitest";

import { browserKeyStore, createLandingServices } from "./browser-landing-services.js";

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(document, "execCommand");
  document.body.replaceChildren();
});

/** Installs a clipboard API, or removes it, as a plain-HTTP page does not have one. */
function setClipboard(writeText: ((text: string) => Promise<void>) | undefined): void {
  Reflect.deleteProperty(navigator, "clipboard");
  if (writeText !== undefined) {
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  }
}

interface CopyCommand {
  readonly calls: string[];
  readonly selected: string[];
}

/** Installs the browser copy command; it records what is selected when it runs. */
function setCopyCommand(result: boolean | Error): CopyCommand {
  const record: CopyCommand = { calls: [], selected: [] };
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: (command: string): boolean => {
      record.calls.push(command);
      const field = document.activeElement;
      if (field instanceof HTMLTextAreaElement) {
        record.selected.push(field.value.slice(field.selectionStart, field.selectionEnd));
      }
      if (result instanceof Error) {
        throw result;
      }
      return result;
    },
  });
  return record;
}

function writeClipboard(text: string): Promise<void> {
  return createLandingServices().writeClipboard(text);
}

describe("the clipboard of the landing services", () => {
  it("uses the clipboard API when it is there and does not touch the page", async () => {
    const writes: string[] = [];
    setClipboard((text) => {
      writes.push(text);
      return Promise.resolve();
    });
    const command = setCopyCommand(true);
    await writeClipboard("http://host/d/AAAAAA");
    expect(writes).toEqual(["http://host/d/AAAAAA"]);
    expect(command.calls).toEqual([]);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("copies through a selection when the clipboard API is absent", async () => {
    setClipboard(undefined);
    const command = setCopyCommand(true);
    await expect(writeClipboard("http://host/d/AAAAAA")).resolves.toBeUndefined();
    expect(command.calls).toEqual(["copy"]);
    expect(command.selected).toEqual(["http://host/d/AAAAAA"]);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("gives the focus back to the element that had it", async () => {
    setClipboard(undefined);
    setCopyCommand(true);
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    await writeClipboard("x");
    expect(document.activeElement).toBe(button);
  });

  it("an absent clipboard API never throws out of the call", async () => {
    setClipboard(undefined);
    const services = createLandingServices();
    let pending: Promise<void> | undefined;
    expect(() => {
      pending = services.writeClipboard("x");
    }).not.toThrow();
    await expect(pending).rejects.toThrow("The clipboard is not available on this page");
  });

  it("rejects when the page has no clipboard API and no copy command", async () => {
    setClipboard(undefined);
    await expect(writeClipboard("x")).rejects.toBeInstanceOf(Error);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("rejects when the copy command says no or throws, and leaves no field behind", async () => {
    setClipboard(undefined);
    setCopyCommand(false);
    await expect(writeClipboard("x")).rejects.toBeInstanceOf(Error);
    setCopyCommand(new Error("no gesture"));
    await expect(writeClipboard("x")).rejects.toBeInstanceOf(Error);
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("reports a refusal of the clipboard API as before and does not use the copy command", async () => {
    setClipboard(() => Promise.reject(new Error("denied")));
    const command = setCopyCommand(true);
    await expect(writeClipboard("secret")).rejects.toThrow("denied");
    expect(command.calls).toEqual([]);
  });

  it("treats a clipboard object without writeText as absent", async () => {
    Object.defineProperty(navigator, "clipboard", { value: {}, configurable: true });
    const command = setCopyCommand(true);
    await expect(writeClipboard("x")).resolves.toBeUndefined();
    expect(command.calls).toEqual(["copy"]);
  });
});

/** Makes a property of `window` throw on access, as a browser that blocks the storage of sites does. */
function blockWindowProperty(name: "localStorage" | "sessionStorage"): () => void {
  const original = Object.getOwnPropertyDescriptor(window, name);
  Object.defineProperty(window, name, {
    configurable: true,
    get(): never {
      throw new DOMException("The operation is insecure.", "SecurityError");
    },
  });
  return (): void => {
    if (original !== undefined) {
      Object.defineProperty(window, name, original);
    }
  };
}

/** A storage whose every call throws, as a full or locked storage does. */
function throwingStorage(): Storage {
  const fail = (): never => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  };
  return {
    length: 0,
    clear: fail,
    getItem: fail,
    key: fail,
    removeItem: fail,
    setItem: fail,
  };
}

describe("the key/value stores of the browser", () => {
  it("CP-01 keep their values in the page when the browser blocks the storage of sites", () => {
    const restore = [blockWindowProperty("localStorage"), blockWindowProperty("sessionStorage")];
    try {
      const services = createLandingServices();
      expect(services.localStore.getItem("openresus.locale")).toBeNull();
      services.localStore.setItem("openresus.locale", "cs");
      services.sessionStore.setItem("openresus.token", "x");
      expect(services.localStore.getItem("openresus.locale")).toBe("cs");
      expect(services.sessionStore.getItem("openresus.token")).toBe("x");
      services.localStore.removeItem?.("openresus.locale");
      expect(services.localStore.getItem("openresus.locale")).toBeNull();
    } finally {
      restore.forEach((undo) => {
        undo();
      });
    }
  });

  it("CP-01 keep a value in the page when the storage refuses to read or write it", () => {
    const store = browserKeyStore(throwingStorage);
    expect(store.getItem("key")).toBeNull();
    expect(() => {
      store.setItem("key", "value");
    }).not.toThrow();
    expect(store.getItem("key")).toBe("value");
    expect(() => {
      store.removeItem?.("key");
    }).not.toThrow();
    expect(store.getItem("key")).toBeNull();
  });

  it("CP-01 write through to a working storage and read what it holds", () => {
    localStorage.setItem("openresus.test.key", "stored");
    const store = browserKeyStore(() => localStorage);
    expect(store.getItem("openresus.test.key")).toBe("stored");
    store.setItem("openresus.test.key", "changed");
    expect(localStorage.getItem("openresus.test.key")).toBe("changed");
    store.removeItem?.("openresus.test.key");
    expect(localStorage.getItem("openresus.test.key")).toBeNull();
  });
});
