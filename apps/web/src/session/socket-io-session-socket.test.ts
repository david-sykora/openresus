import { afterEach, describe, expect, it, vi } from "vitest";

import { createBrowserSessionSocket, SESSION_NAMESPACE } from "./socket-io-session-socket.js";

type Listener = (...args: unknown[]) => void;

interface FakeIoSocket {
  readonly listeners: Map<string, Listener>;
  readonly emitted: unknown[][];
  connects: number;
  disconnects: number;
  on(event: string, listener: Listener): void;
  emit(...args: unknown[]): void;
  connect(): void;
  disconnect(): void;
}

interface CreatedSockets {
  readonly sockets: FakeIoSocket[];
  readonly calls: unknown[][];
}

const created = vi.hoisted((): CreatedSockets => ({ sockets: [], calls: [] }));

vi.mock("socket.io-client", () => ({
  io: (...args: unknown[]): unknown => {
    created.calls.push(args);
    const socket: FakeIoSocket = {
      listeners: new Map(),
      emitted: [],
      connects: 0,
      disconnects: 0,
      on(event, listener): void {
        this.listeners.set(event, listener);
      },
      emit(...emitted): void {
        this.emitted.push(emitted);
      },
      connect(): void {
        this.connects += 1;
      },
      disconnect(): void {
        this.disconnects += 1;
      },
    };
    created.sockets.push(socket);
    return socket;
  },
}));

function lastSocket(): FakeIoSocket {
  const socket = created.sockets.at(-1);
  if (socket === undefined) {
    throw new Error("No socket was created");
  }
  return socket;
}

afterEach(() => {
  created.sockets.length = 0;
  created.calls.length = 0;
});

describe("browser session socket", () => {
  it("opens the session namespace without connecting", () => {
    createBrowserSessionSocket();
    expect(created.calls).toEqual([[SESSION_NAMESPACE, { autoConnect: false }]]);
    expect(lastSocket().connects).toBe(0);
  });

  it("connects and disconnects on request", () => {
    const socket = createBrowserSessionSocket();
    socket.connect();
    socket.disconnect();
    expect(lastSocket().connects).toBe(1);
    expect(lastSocket().disconnects).toBe(1);
  });

  it("forwards connection events and server events to the listeners", () => {
    const socket = createBrowserSessionSocket();
    const seen: unknown[] = [];
    socket.onConnect(() => seen.push("connect"));
    socket.onDisconnect((reason) => seen.push(reason));
    socket.onConnectError(() => seen.push("error"));
    socket.onEvent("patient:snapshot", (payload) => seen.push(payload));
    const listeners = lastSocket().listeners;
    listeners.get("connect")?.();
    listeners.get("disconnect")?.("transport close");
    listeners.get("connect_error")?.();
    listeners.get("patient:snapshot")?.({ seq: 1 });
    expect(seen).toEqual(["connect", "transport close", "error", { seq: 1 }]);
  });

  it("emits an event with its payload and acknowledgement callback", () => {
    const socket = createBrowserSessionSocket();
    const acknowledge = (): void => undefined;
    socket.emit("time:sync", { clientSentAt: 1 }, acknowledge);
    expect(lastSocket().emitted).toEqual([["time:sync", { clientSentAt: 1 }, acknowledge]]);
  });
});
