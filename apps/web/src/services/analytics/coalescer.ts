import type { Clock, TimerHandle } from "@openresus/kernel";

import type { SentProperties } from "./property-filter.js";
import type { ContextCell } from "./training-context.js";

/** How long events of the same name are held together, in milliseconds (AE-06). */
export const COALESCE_MS = 1000;

/** One event as the app reported it, with the context it was reported in. */
export interface TrackedEvent {
  readonly name: string;
  readonly properties: SentProperties;
  readonly cell: ContextCell;
}

/** An event ready to be sent: a tracked event and how many of them it stands for. */
export interface CoalescedEvent extends TrackedEvent {
  readonly count: number;
}

/** The events of one name that wait for their quiet time. */
class PendingGroup {
  private latest: TrackedEvent;
  private total = 1;
  public timer: TimerHandle | undefined;

  public constructor(first: TrackedEvent) {
    this.latest = first;
  }

  public get name(): string {
    return this.latest.name;
  }

  public add(event: TrackedEvent): void {
    this.latest = event;
    this.total += 1;
  }

  public result(): CoalescedEvent {
    return { ...this.latest, count: this.total };
  }
}

/**
 * Joins events of the same name that follow each other within {@link COALESCE_MS} (a fader drag, a held
 * key) into one with the last properties and the number of events (AE-06). The group is sent when
 * the window after its last event has passed. Groups go out in the order of their first event: when a
 * group is due, the groups that began before it go first, so different names never swap places. Time
 * comes from the injected clock.
 */
export class Coalescer {
  private readonly groups: PendingGroup[] = [];

  /**
   * @param clock - The injected clock; it runs the windows.
   * @param emit - Receives each finished group.
   * @param windowMs - The quiet time; {@link COALESCE_MS} by default.
   */
  public constructor(
    private readonly clock: Clock,
    private readonly emit: (event: CoalescedEvent) => void,
    private readonly windowMs: number = COALESCE_MS,
  ) {}

  /**
   * Takes an event: it starts a group, or joins the open group of its name and restarts the window.
   *
   * @param event - The event.
   */
  public add(event: TrackedEvent): void {
    let group = this.groups.find((candidate) => candidate.name === event.name);
    if (group === undefined) {
      group = new PendingGroup(event);
      this.groups.push(group);
    } else {
      group.add(event);
      if (group.timer !== undefined) {
        this.clock.clearTimeout(group.timer);
      }
    }
    const due = group;
    due.timer = this.clock.setTimeout(() => {
      this.release(due);
    }, this.windowMs);
  }

  /** Sends every group now, in the order of their first event. */
  public flush(): void {
    this.release(this.groups.at(-1));
  }

  /** Sends `last` and every group that began before it. */
  private release(last: PendingGroup | undefined): void {
    const index = last === undefined ? -1 : this.groups.indexOf(last);
    for (const group of this.groups.splice(0, index + 1)) {
      if (group.timer !== undefined) {
        this.clock.clearTimeout(group.timer);
      }
      this.emit(group.result());
    }
  }
}
