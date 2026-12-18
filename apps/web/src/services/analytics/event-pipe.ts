import type { CoalescedEvent } from "./coalescer.js";
import type { PropertyValue } from "./property-filter.js";

/** The most events the pipe holds while the tracker is not there; the oldest is dropped first. */
export const MAX_QUEUED_EVENTS = 100;

/** The `track` function of the tracker script, with its receiver bound. */
export type TrackFunction = (name: string, data: Readonly<Record<string, PropertyValue>>) => void;

/**
 * The function `window.umami.track` of the tracker script, once the script has run.
 *
 * @param scope - The window of the page.
 * @returns A function that calls it, or `undefined` while the script is missing, blocked or not yet run.
 */
export function trackerOf(scope: object): TrackFunction | undefined {
  const umami: unknown = Reflect.get(scope, "umami");
  if (typeof umami !== "object" || umami === null) {
    return undefined;
  }
  const track: unknown = Reflect.get(umami, "track");
  if (typeof track !== "function") {
    return undefined;
  }
  return (name, data) => {
    Reflect.apply(track, umami, [name, data]);
  };
}

/** The properties an event is sent with: its own, the count of a group, the role and the training reference. */
function dataOf(event: CoalescedEvent): Readonly<Record<string, PropertyValue>> {
  const { role, trainingRef } = event.cell;
  return {
    ...event.properties,
    ...(event.count > 1 ? { count: event.count } : {}),
    ...(role === undefined ? {} : { role }),
    ...(trainingRef === undefined ? {} : { trainingRef }),
  };
}

/**
 * Sends events to the tracker in order (AE-01). Until the tracker script has run, and while
 * the training reference of the first event is being computed, events wait in a queue of at most
 * {@link MAX_QUEUED_EVENTS}. A tracker that throws costs the event, never the app.
 */
export class EventPipe {
  private readonly queue: CoalescedEvent[] = [];

  /**
   * @param scope - The window of the page; the tracker is `scope.umami`.
   * @param limit - The queue bound; {@link MAX_QUEUED_EVENTS} by default.
   */
  public constructor(
    private readonly scope: object,
    private readonly limit: number = MAX_QUEUED_EVENTS,
  ) {}

  /** The number of events that wait. */
  public get waiting(): number {
    return this.queue.length;
  }

  /**
   * Queues an event and sends what can be sent.
   *
   * @param event - The event.
   */
  public push(event: CoalescedEvent): void {
    this.queue.push(event);
    if (this.queue.length > this.limit) {
      this.queue.shift();
    }
    this.drain();
  }

  /** Sends the waiting events, oldest first, as far as the tracker is there and the references are known. */
  public drain(): void {
    const track = trackerOf(this.scope);
    if (track === undefined) {
      return;
    }
    for (let head = this.queue[0]; head?.cell.settled === true; head = this.queue[0]) {
      this.queue.shift();
      try {
        track(head.name, dataOf(head));
      } catch {
        // The tracker threw (blocked, broken or an old version): the event is lost, the app goes on.
      }
    }
  }
}
