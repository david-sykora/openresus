import { createRecordingAudioService } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, RecordingAudioService } from "@openresus/device-sdk";
import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { TimeSyncRequestSchema } from "@openresus/protocol";

import { NO_ANALYTICS } from "../services/analytics/analytics-sink.js";
import { FakeSessionSocket } from "../session/fake-session-socket.test-support.js";
import {
  TEST_CLIENT_ID,
  createRecordingLogger,
  joinAckWire,
} from "../session/fixtures.test-support.js";

import type {
  AppServices,
  HttpGet,
  HttpPost,
  KeyValueStore,
  MediaQuery,
} from "../services/app-services.js";
import type { RecordingLogger } from "../session/fixtures.test-support.js";

/** A fake server answer to a GET request. */
export interface HttpAnswer {
  readonly status: number;
  readonly body: unknown;
}

/** What the fake network does with a GET request. */
export type HttpBehaviour = HttpAnswer | "networkFailure" | "notJson";

/** The local clock reading at the start of a test. */
export const SERVICES_START_MS = 1000;

/** A socket that connects by itself shortly after `connect()`, like a reachable server. */
export class AutoConnectSocket extends FakeSessionSocket {
  override connect(): void {
    super.connect();
    queueMicrotask(() => {
      this.simulateConnect();
    });
  }
}

/** Options of {@link createTestServices}. */
export interface TestServicesOptions {
  /** The devices of the app. */
  readonly devices?: readonly AnyDeviceDefinition[];
  /** The answer to `GET /api/sessions/:code/public`; a running session by default. */
  readonly http?: HttpBehaviour;
  /** The acknowledgement of `session:join`; a successful join by default. */
  readonly joinAck?: unknown;
}

/** Fake services with handles on what they created. */
export interface TestServices {
  readonly services: AppServices;
  readonly clock: FakeClock;
  /** Every socket the app created. */
  readonly sockets: AutoConnectSocket[];
  /** The audio service of every device that was started. */
  readonly audios: RecordingAudioService[];
  /** The paths of the GET requests. */
  readonly requests: string[];
  /** The paths of the POST requests. */
  readonly posts: string[];
  readonly logger: RecordingLogger;
}

/** The public information of a session that allows `monitor-l15` and has no scenario that locks a model. */
export function publicInfoBody(status = "running"): Record<string, unknown> {
  return { allowedDevices: ["monitor-l15"], status, lockedDevices: [] };
}

function runningSession(): HttpAnswer {
  return { status: 200, body: publicInfoBody() };
}

/** A media query that never matches. Breakpoint tests supply their own. */
function closedQuery(): MediaQuery {
  return {
    matches: false,
    addEventListener(): void {
      // The query never changes.
    },
    removeEventListener(): void {
      // Nothing was subscribed.
    },
  };
}

/** An empty store, so a test starts without a saved language. */
function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value);
    },
  };
}

function createHttpPost(posts: string[]): HttpPost {
  return (path) => {
    posts.push(path);
    return Promise.resolve({
      status: 404,
      json: () => Promise.resolve({ error: "notFound" }),
    });
  };
}

function createHttpGet(behaviour: HttpBehaviour, requests: string[]): HttpGet {
  return (path) => {
    requests.push(path);
    if (behaviour === "networkFailure") {
      return Promise.reject(new Error("The network is down"));
    }
    if (behaviour === "notJson") {
      return Promise.resolve({
        status: 200,
        json: () => Promise.reject(new SyntaxError("Not JSON")),
      });
    }
    return Promise.resolve({
      status: behaviour.status,
      json: () => Promise.resolve(behaviour.body),
    });
  };
}

function createSocket(options: TestServicesOptions, clock: FakeClock): AutoConnectSocket {
  const socket = new AutoConnectSocket();
  socket.respondTo(
    "session:join",
    () => options.joinAck ?? joinAckWire(0, clock.now() + SERVICES_START_MS),
  );
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    return {
      ok: true,
      clientSentAt: request.clientSentAt,
      sessionTimeMs: clock.now() + SERVICES_START_MS,
    };
  });
  return socket;
}

/** Creates app services without network, audio hardware or storage. */
export function createTestServices(options: TestServicesOptions = {}): TestServices {
  const clock = createFakeClock(SERVICES_START_MS);
  const sockets: AutoConnectSocket[] = [];
  const audios: RecordingAudioService[] = [];
  const requests: string[] = [];
  const posts: string[] = [];
  const logger = createRecordingLogger();
  const services: AppServices = {
    devices: options.devices ?? [],
    httpGet: createHttpGet(options.http ?? runningSession(), requests),
    httpPost: createHttpPost(posts),
    createSocket: () => {
      const socket = createSocket(options, clock);
      sockets.push(socket);
      return socket;
    },
    clock,
    createAudioService: (audioClock) => {
      const audio = createRecordingAudioService(audioClock);
      audios.push(audio);
      return audio;
    },
    loadClientId: () => TEST_CLIENT_ID,
    logger,
    matchMedia: () => closedQuery(),
    writeClipboard: () => Promise.resolve(),
    localStore: memoryStore(),
    sessionStore: memoryStore(),
    analytics: NO_ANALYTICS,
  };
  return { services, clock, sockets, audios, requests, posts, logger };
}
