import type { Page, Request, WebSocketRoute } from "@playwright/test";

/** Glob of the Socket.IO WebSocket connection of the device page. */
const SOCKET_URL_GLOB = "**/socket.io/**";

/** Prefix of a Socket.IO acknowledgement packet in the namespace frame: engine message `4`, packet type `3`. */
const ACK_PACKET_PREFIX = "43";

/**
 * Close code the tap gives. A page cannot close a WebSocket with a code other than 1000 or 3000 to
 * 4999, and the tap closes the real connection with the same code.
 */
const CLOSE_CODE = 1000;

/**
 * A tap on the Socket.IO connection of a device page, for the journeys that
 * have to hurt it: it can swallow the answers the server sends and close the
 * socket from outside, and it counts how often the page sent a given action,
 * on the WebSocket and in the long-polling requests that follow a reconnect.
 *
 * It sits in the browser, so the session server and the web app run unchanged. Its route is on
 * the page and connects to the original URL; the page origin is `PREVIEW_ORIGIN`, which the
 * browser of the worker maps to the worker's preview server (`fixtures/test.ts`), so the tap needs
 * no address of its own.
 */
export class DeviceSocketTap {
  private readonly sent: string[] = [];
  private current: WebSocketRoute | undefined;
  private swallowing = false;

  private constructor() {
    // Created through `install`, which needs the page.
  }

  /** Taps the sockets the page opens from now on; call it before the page opens the device. */
  public static async install(page: Page): Promise<DeviceSocketTap> {
    const tap = new DeviceSocketTap();
    page.on("request", (request: Request) => {
      const body = request.postData();
      if (request.method() === "POST" && body !== null && request.url().includes("/socket.io/")) {
        tap.sent.push(body);
      }
    });
    await page.routeWebSocket(SOCKET_URL_GLOB, (route: WebSocketRoute) => {
      const server = route.connectToServer();
      tap.current = route;
      tap.swallowing = false;
      route.onMessage((message: string | Buffer) => {
        if (typeof message === "string") {
          tap.sent.push(message);
        }
        server.send(message);
      });
      server.onMessage((message: string | Buffer) => {
        if (!(
          tap.swallowing &&
          typeof message === "string" &&
          message.startsWith(ACK_PACKET_PREFIX)
        )) {
          route.send(message);
        }
      });
    });
    return tap;
  }

  /** Whether the page has a WebSocket open through the tap (the upgrade from long polling happened). */
  public isUpgraded(): boolean {
    return this.current !== undefined;
  }

  /** From now on the answers of the server on this connection do not reach the page. */
  public swallowAnswers(): void {
    this.swallowing = true;
  }

  /** Closes the WebSocket (closing the page side closes the server side too), as a lost network would; the page then reconnects by itself. */
  public async closeSocket(): Promise<void> {
    await this.current?.close({ code: CLOSE_CODE });
  }

  /** How many times the page sent a message that contains `text`, for example an action type. */
  public timesSent(text: string): number {
    return this.sent.filter((message) => message.includes(text)).length;
  }
}
