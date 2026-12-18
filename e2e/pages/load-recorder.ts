import { gzipSync } from "node:zlib";

import type { Page, Request } from "@playwright/test";

/** What a recorded request is, from its address and the type the browser reports. */
export type RequestKind =
  "script" | "style" | "image" | "font" | "audio" | "api" | "socket" | "other";

/** One request of a page load, with the response when there was one. */
export interface RecordedRequest {
  /** The full address. */
  readonly url: string;
  /** The path of the address, for example `/assets/index-a1b2c3d4.js`. */
  readonly path: string;
  readonly kind: RequestKind;
  /** The decoded size of the body in bytes, filled in when the response of a script or style sheet has been read; 0 otherwise. */
  bytes: number;
  /** The size of the body compressed with `zlib.gzipSync`, so it does not depend on the server; 0 for the other kinds. */
  gzipBytes: number;
  /** The text of a script or a style sheet; empty for the other kinds. */
  text: string;
}

const SCRIPT_PATH = /\.m?js$/u;
const FONT_PATH = /\.(?:woff2?|ttf|otf)$/u;
const AUDIO_PATH = /\.(?:mp3|ogg|wav|m4a|aac|opus)$/u;

function kindOf(path: string, resourceType: string): RequestKind {
  if (path.startsWith("/api/")) {
    return "api";
  }
  if (path.startsWith("/socket.io")) {
    return "socket";
  }
  if (SCRIPT_PATH.test(path)) {
    return "script";
  }
  if (path.endsWith(".css")) {
    return "style";
  }
  if (resourceType === "font" || FONT_PATH.test(path)) {
    return "font";
  }
  if (resourceType === "media" || AUDIO_PATH.test(path)) {
    return "audio";
  }
  return resourceType === "image" ? "image" : "other";
}

/**
 * Records every request of a page, from the moment the browser starts it, and measures the scripts
 * and style sheets the way a visitor downloads them: each body is compressed with `zlib.gzipSync`
 * (LB-06, LB-07). A request that is still running or fails is recorded too.
 */
export class LoadRecorder {
  private readonly page: Page;
  private readonly requests: RecordedRequest[] = [];
  private readonly running = new Set<Promise<void>>();
  private sockets = 0;

  public constructor(page: Page) {
    this.page = page;
    page.on("request", (request) => {
      this.start(request);
    });
    page.on("websocket", () => {
      this.sockets += 1;
    });
  }

  /**
   * Waits until the page has been quiet, then until every recorded request has finished or failed and
   * its body is read, and returns every request recorded so far.
   */
  public async settle(): Promise<readonly RecordedRequest[]> {
    await this.page.waitForLoadState("networkidle");
    while (this.running.size > 0) {
      await Promise.all([...this.running]);
    }
    return this.requests;
  }

  /**
   * Lets the page run one task of its own, so a request that a timer, an idle callback or an event
   * handler started a moment ago has been announced when this returns.
   */
  public async letPageAsk(): Promise<void> {
    await this.page.evaluate(
      (): Promise<void> =>
        new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = (): void => {
            resolve();
          };
          channel.port2.postMessage(0);
        }),
    );
  }

  /** How many WebSocket connections the page has opened. */
  public webSocketCount(): number {
    return this.sockets;
  }

  private start(request: Request): void {
    const path = new URL(request.url()).pathname;
    const kind = kindOf(path, request.resourceType());
    const entry: RecordedRequest = {
      url: request.url(),
      path,
      kind,
      bytes: 0,
      gzipBytes: 0,
      text: "",
    };
    this.requests.push(entry);
    const running = this.finish(request, entry).then(() => {
      this.running.delete(running);
    });
    this.running.add(running);
  }

  private async finish(request: Request, entry: RecordedRequest): Promise<void> {
    const body = await this.bodyOf(request);
    if (entry.kind === "script" || entry.kind === "style") {
      entry.bytes = body.length;
      entry.gzipBytes = gzipSync(body).length;
      entry.text = body.toString("utf8");
    }
  }

  private async bodyOf(request: Request): Promise<Buffer> {
    try {
      const response = await request.response();
      return response === null ? Buffer.alloc(0) : await response.body();
    } catch {
      // A request that failed, or whose page was left before the body arrived, has no body to
      // measure; it counts as empty, and the request itself stays recorded.
      return Buffer.alloc(0);
    }
  }
}

/** The requests of one kind. */
export function ofKind(
  requests: readonly RecordedRequest[],
  kind: RequestKind,
): readonly RecordedRequest[] {
  return requests.filter((request) => request.kind === kind);
}

/** The sum of the gzip sizes of the requests, in bytes. */
export function gzipTotal(requests: readonly RecordedRequest[]): number {
  return requests.reduce((sum, request) => sum + request.gzipBytes, 0);
}

/** The sum of the decoded sizes of the requests, in bytes. */
export function rawTotal(requests: readonly RecordedRequest[]): number {
  return requests.reduce((sum, request) => sum + request.bytes, 0);
}
