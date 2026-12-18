import { describe, expect, it } from "vitest";

import { DEFAULT_RUN_ALL_LIMIT } from "./clock.js";
import { createFakeClock } from "./fake-clock.js";
import { KernelError } from "./kernel-error.js";

import type { FakeClock } from "./clock.js";
import type { KernelErrorCode } from "./kernel-error.js";

function codeOf(action: () => unknown): KernelErrorCode | "not a KernelError" | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown error; anything but a KernelError is reported as such.
    return error instanceof KernelError ? error.code : "not a KernelError";
  }
  return undefined;
}

describe("createFakeClock", () => {
  it("starts at 0 by default", () => {
    expect(createFakeClock().now()).toBe(0);
  });

  it("starts at the given time", () => {
    expect(createFakeClock(1500).now()).toBe(1500);
  });

  it("rejects a start time that is not finite", () => {
    expect(codeOf(() => createFakeClock(Number.NaN))).toBe("INVALID_TIME");
    expect(codeOf(() => createFakeClock(Number.POSITIVE_INFINITY))).toBe("INVALID_TIME");
  });

  it("clocks are independent of each other", () => {
    const first = createFakeClock();
    const second = createFakeClock();

    first.advanceBy(100);

    expect(first.now()).toBe(100);
    expect(second.now()).toBe(0);
  });
});

describe("FakeClock time movement", () => {
  it("advanceBy moves now() by the given amount, including 0", () => {
    const clock = createFakeClock(10);

    clock.advanceBy(5);
    clock.advanceBy(0);

    expect(clock.now()).toBe(15);
  });

  it("advanceTo moves now() to the target, also to the current time", () => {
    const clock = createFakeClock(10);

    clock.advanceTo(10);
    expect(clock.now()).toBe(10);

    clock.advanceTo(250);
    expect(clock.now()).toBe(250);
  });

  it("advanceBy rejects negative and non-finite amounts without moving time", () => {
    const clock = createFakeClock(10);

    expect(
      codeOf(() => {
        clock.advanceBy(-1);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.advanceBy(Number.NaN);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.advanceBy(Number.POSITIVE_INFINITY);
      }),
    ).toBe("INVALID_DELAY");
    expect(clock.now()).toBe(10);
  });

  it("advanceTo rejects the past and non-finite targets without moving time", () => {
    const clock = createFakeClock(10);

    expect(
      codeOf(() => {
        clock.advanceTo(9.999);
      }),
    ).toBe("INVALID_TIME");
    expect(
      codeOf(() => {
        clock.advanceTo(Number.NaN);
      }),
    ).toBe("INVALID_TIME");
    expect(
      codeOf(() => {
        clock.advanceTo(Number.POSITIVE_INFINITY);
      }),
    ).toBe("INVALID_TIME");
    expect(clock.now()).toBe(10);
  });
});

describe("FakeClock setTimeout", () => {
  it("fires a timeout exactly when it becomes due", () => {
    const clock = createFakeClock();
    const fired: number[] = [];
    clock.setTimeout(() => fired.push(clock.now()), 100);

    clock.advanceBy(99);
    expect(fired).toEqual([]);

    clock.advanceBy(1);
    expect(fired).toEqual([100]);
  });

  it("fires a timeout only once", () => {
    const clock = createFakeClock();
    let count = 0;
    clock.setTimeout(() => (count += 1), 10);

    clock.advanceBy(1000);

    expect(count).toBe(1);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("a timeout with delay 0 fires on the next advance, even by 0", () => {
    const clock = createFakeClock(5);
    const fired: number[] = [];
    clock.setTimeout(() => fired.push(clock.now()), 0);
    expect(fired).toEqual([]);

    clock.advanceBy(0);

    expect(fired).toEqual([5]);
  });

  it("timers fire in due-time order regardless of scheduling order", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setTimeout(() => fired.push("c"), 300);
    clock.setTimeout(() => fired.push("a"), 100);
    clock.setTimeout(() => fired.push("b"), 200);

    clock.advanceBy(1000);

    expect(fired).toEqual(["a", "b", "c"]);
  });

  it("timers with the same due time fire in scheduling order", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setTimeout(() => fired.push("first"), 50);
    clock.setTimeout(() => fired.push("second"), 50);
    clock.setTimeout(() => fired.push("third"), 50);

    clock.advanceBy(50);

    expect(fired).toEqual(["first", "second", "third"]);
  });

  it("now() equals each due time inside callbacks and the target afterwards", () => {
    const clock = createFakeClock(1000);
    const seen: number[] = [];
    clock.setTimeout(() => seen.push(clock.now()), 30);
    clock.setTimeout(() => seen.push(clock.now()), 10);
    clock.setTimeout(() => seen.push(clock.now()), 20);

    clock.advanceBy(500);

    expect(seen).toEqual([1010, 1020, 1030]);
    expect(clock.now()).toBe(1500);
  });

  it("does not fire timers that are due after the target time", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setTimeout(() => fired.push("early"), 10);
    clock.setTimeout(() => fired.push("late"), 11);

    clock.advanceTo(10);

    expect(fired).toEqual(["early"]);
    expect(clock.pendingTimerCount()).toBe(1);
  });

  it("supports fractional delays", () => {
    const clock = createFakeClock();
    const seen: number[] = [];
    clock.setTimeout(() => seen.push(clock.now()), 0.5);

    clock.advanceBy(1);

    expect(seen).toEqual([0.5]);
  });

  it("rejects negative and non-finite delays without scheduling", () => {
    const clock = createFakeClock();
    const noop = (): void => undefined;

    expect(
      codeOf(() => {
        clock.setTimeout(noop, -1);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.setTimeout(noop, Number.NaN);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.setTimeout(noop, Number.POSITIVE_INFINITY);
      }),
    ).toBe("INVALID_DELAY");
    expect(clock.pendingTimerCount()).toBe(0);
  });
});

describe("FakeClock nested timers", () => {
  it("a timer scheduled in a callback fires in the same advance if due", () => {
    const clock = createFakeClock();
    const fired: number[] = [];
    clock.setTimeout(() => {
      fired.push(clock.now());
      clock.setTimeout(() => fired.push(clock.now()), 20);
    }, 10);

    clock.advanceBy(100);

    expect(fired).toEqual([10, 30]);
  });

  it("a timer scheduled in a callback stays pending if not yet due", () => {
    const clock = createFakeClock();
    let nestedFired = false;
    clock.setTimeout(() => {
      clock.setTimeout(() => {
        nestedFired = true;
      }, 100);
    }, 10);

    clock.advanceBy(50);

    expect(nestedFired).toBe(false);
    expect(clock.pendingTimerCount()).toBe(1);

    clock.advanceBy(60);

    expect(nestedFired).toBe(true);
  });

  it("a zero-delay timer scheduled in a callback runs after already scheduled timers of that time", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setTimeout(() => {
      fired.push("outer");
      clock.setTimeout(() => fired.push("nested"), 0);
    }, 10);
    clock.setTimeout(() => fired.push("sibling"), 10);

    clock.advanceBy(10);

    expect(fired).toEqual(["outer", "sibling", "nested"]);
  });

  it("a callback error propagates and leaves the clock at the failing timer", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setTimeout(() => {
      throw new Error("boom");
    }, 10);
    clock.setTimeout(() => fired.push("after"), 20);

    expect(() => {
      clock.advanceBy(100);
    }).toThrow("boom");
    expect(clock.now()).toBe(10);
    expect(clock.pendingTimerCount()).toBe(1);

    clock.advanceBy(100);

    expect(fired).toEqual(["after"]);
  });
});

describe("FakeClock setInterval", () => {
  it("an interval repeats every period", () => {
    const clock = createFakeClock();
    const seen: number[] = [];
    clock.setInterval(() => seen.push(clock.now()), 100);

    clock.advanceBy(350);

    expect(seen).toEqual([100, 200, 300]);
    expect(clock.pendingTimerCount()).toBe(1);
  });

  it("an interval keeps its phase across several advances", () => {
    const clock = createFakeClock();
    const seen: number[] = [];
    clock.setInterval(() => seen.push(clock.now()), 100);

    clock.advanceBy(150);
    clock.advanceBy(100);
    clock.advanceBy(100);

    expect(seen).toEqual([100, 200, 300]);
  });

  it("intervals and timeouts interleave in due-time order", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setInterval(() => fired.push(`i@${String(clock.now())}`), 30);
    clock.setTimeout(() => fired.push(`t@${String(clock.now())}`), 45);

    clock.advanceBy(100);

    expect(fired).toEqual(["i@30", "t@45", "i@60", "i@90"]);
  });

  it("an interval that is due together with a timeout keeps scheduling order", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setInterval(() => fired.push("interval"), 10);
    clock.setTimeout(() => fired.push("timeout"), 20);

    clock.advanceBy(20);

    // Both are due at 20; the interval was re-armed at 10, after the timeout was scheduled.
    expect(fired).toEqual(["interval", "timeout", "interval"]);
  });

  it("supports fractional periods", () => {
    const clock = createFakeClock();
    let count = 0;
    clock.setInterval(() => (count += 1), 0.25);

    clock.advanceBy(1);

    expect(count).toBe(4);
  });

  it("rejects zero, negative and non-finite periods without scheduling", () => {
    const clock = createFakeClock();
    const noop = (): void => undefined;

    expect(
      codeOf(() => {
        clock.setInterval(noop, 0);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.setInterval(noop, -5);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.setInterval(noop, Number.NaN);
      }),
    ).toBe("INVALID_DELAY");
    expect(
      codeOf(() => {
        clock.setInterval(noop, Number.POSITIVE_INFINITY);
      }),
    ).toBe("INVALID_DELAY");
    expect(clock.pendingTimerCount()).toBe(0);
  });
});

describe("FakeClock clearing", () => {
  it("clearTimeout prevents a pending timeout from firing", () => {
    const clock = createFakeClock();
    let fired = false;
    const handle = clock.setTimeout(() => {
      fired = true;
    }, 10);

    clock.clearTimeout(handle);
    clock.advanceBy(100);

    expect(fired).toBe(false);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("clearInterval stops an interval", () => {
    const clock = createFakeClock();
    let count = 0;
    const handle = clock.setInterval(() => (count += 1), 10);

    clock.advanceBy(35);
    clock.clearInterval(handle);
    clock.advanceBy(100);

    expect(count).toBe(3);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("an interval can clear itself inside its callback", () => {
    const clock = createFakeClock();
    let count = 0;
    const handle = clock.setInterval(() => {
      count += 1;
      if (count === 2) {
        clock.clearInterval(handle);
      }
    }, 10);

    clock.advanceBy(1000);

    expect(count).toBe(2);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("a callback can clear another pending timer due later in the same advance", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    const victim = clock.setTimeout(() => fired.push("victim"), 20);
    clock.setTimeout(() => {
      fired.push("killer");
      clock.clearTimeout(victim);
    }, 10);

    clock.advanceBy(100);

    expect(fired).toEqual(["killer"]);
  });

  it("clearing a fired, cleared or foreign handle does nothing", () => {
    const clock = createFakeClock();
    const other = createFakeClock();
    const fired = clock.setTimeout(() => undefined, 1);
    const cleared = clock.setTimeout(() => undefined, 1000);
    const foreign = other.setTimeout(() => undefined, 1000);
    clock.advanceBy(1);
    clock.clearTimeout(cleared);

    clock.clearTimeout(fired);
    clock.clearTimeout(cleared);
    clock.clearInterval(foreign);

    expect(clock.pendingTimerCount()).toBe(0);
    expect(other.pendingTimerCount()).toBe(1);
  });

  it("clearTimeout and clearInterval accept handles of either kind", () => {
    const clock = createFakeClock();
    const timeout = clock.setTimeout(() => undefined, 10);
    const interval = clock.setInterval(() => undefined, 10);

    clock.clearInterval(timeout);
    clock.clearTimeout(interval);

    expect(clock.pendingTimerCount()).toBe(0);
  });
});

describe("FakeClock pendingTimerCount", () => {
  it("counts scheduled timers and intervals, not fired or cleared ones", () => {
    const clock = createFakeClock();
    expect(clock.pendingTimerCount()).toBe(0);

    const timeout = clock.setTimeout(() => undefined, 10);
    clock.setTimeout(() => undefined, 20);
    clock.setInterval(() => undefined, 5);
    expect(clock.pendingTimerCount()).toBe(3);

    clock.clearTimeout(timeout);
    expect(clock.pendingTimerCount()).toBe(2);

    clock.advanceBy(20);
    expect(clock.pendingTimerCount()).toBe(1);
  });
});

describe("FakeClock runAll", () => {
  it("fires all timers, including nested ones, and advances to the last due time", () => {
    const clock = createFakeClock();
    const seen: number[] = [];
    clock.setTimeout(() => {
      seen.push(clock.now());
      clock.setTimeout(() => seen.push(clock.now()), 1000);
    }, 10);
    clock.setTimeout(() => seen.push(clock.now()), 500);

    clock.runAll();

    expect(seen).toEqual([10, 500, 1010]);
    expect(clock.now()).toBe(1010);
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("does nothing when no timers are pending", () => {
    const clock = createFakeClock(7);

    clock.runAll();

    expect(clock.now()).toBe(7);
  });

  it("allows exactly maxTimers firings", () => {
    const clock = createFakeClock();
    let count = 0;
    for (let index = 0; index < 3; index += 1) {
      clock.setTimeout(() => (count += 1), index);
    }

    clock.runAll(3);

    expect(count).toBe(3);
  });

  it("throws TIMER_LIMIT_EXCEEDED when more than maxTimers would fire", () => {
    const clock = createFakeClock();
    let count = 0;
    for (let index = 0; index < 4; index += 1) {
      clock.setTimeout(() => (count += 1), index);
    }

    expect(
      codeOf(() => {
        clock.runAll(3);
      }),
    ).toBe("TIMER_LIMIT_EXCEEDED");
    expect(count).toBe(3);
    expect(clock.pendingTimerCount()).toBe(1);
  });

  it("a running interval ends in TIMER_LIMIT_EXCEEDED after the default limit", () => {
    const clock = createFakeClock();
    let count = 0;
    clock.setInterval(() => (count += 1), 1);

    expect(
      codeOf(() => {
        clock.runAll();
      }),
    ).toBe("TIMER_LIMIT_EXCEEDED");
    expect(count).toBe(DEFAULT_RUN_ALL_LIMIT);
  });

  it("maxTimers of 0 allows no firing when a timer is pending", () => {
    const clock = createFakeClock();
    clock.setTimeout(() => undefined, 1);

    expect(
      codeOf(() => {
        clock.runAll(0);
      }),
    ).toBe("TIMER_LIMIT_EXCEEDED");
    expect(clock.pendingTimerCount()).toBe(1);
  });
});

describe("FakeClock re-entrant time movement", () => {
  const operations: readonly (readonly [string, (clock: FakeClock) => void])[] = [
    [
      "advanceBy",
      (clock: FakeClock): void => {
        clock.advanceBy(5);
      },
    ],
    [
      "advanceTo",
      (clock: FakeClock): void => {
        clock.advanceTo(1000);
      },
    ],
    [
      "runAll",
      (clock: FakeClock): void => {
        clock.runAll();
      },
    ],
  ];

  it.each(operations)(
    "%s inside a timer callback throws REENTRANT_ADVANCE out of the outer call",
    (_name, operation) => {
      const clock = createFakeClock();
      clock.setTimeout(() => {
        operation(clock);
      }, 10);

      expect(
        codeOf(() => {
          clock.advanceBy(100);
        }),
      ).toBe("REENTRANT_ADVANCE");
      expect(clock.now()).toBe(10);
    },
  );

  it.each(operations)(
    "the clock stays usable after %s was rejected inside a callback",
    (_name, operation) => {
      const clock = createFakeClock();
      const fired: number[] = [];
      clock.setTimeout(() => {
        operation(clock);
      }, 10);
      clock.setTimeout(() => fired.push(clock.now()), 20);
      expect(
        codeOf(() => {
          clock.advanceBy(100);
        }),
      ).toBe("REENTRANT_ADVANCE");

      clock.advanceBy(100);

      expect(fired).toEqual([20]);
      expect(clock.now()).toBe(110);
      expect(clock.pendingTimerCount()).toBe(0);
    },
  );

  it.each(operations)(
    "a callback that catches the %s rejection lets the outer advance finish without time going backwards",
    (_name, operation) => {
      const clock = createFakeClock();
      const seen: number[] = [];
      let rejected: KernelErrorCode | "not a KernelError" | undefined;
      clock.setTimeout(() => {
        seen.push(clock.now());
        rejected = codeOf(() => {
          operation(clock);
        });
        seen.push(clock.now());
      }, 10);
      clock.setTimeout(() => seen.push(clock.now()), 20);

      clock.advanceBy(50);
      seen.push(clock.now());

      expect(rejected).toBe("REENTRANT_ADVANCE");
      expect(seen).toEqual([10, 10, 20, 50]);
    },
  );

  it("rejects re-entrant calls before validating their arguments", () => {
    const clock = createFakeClock();
    let rejected: KernelErrorCode | "not a KernelError" | undefined;
    clock.setTimeout(() => {
      rejected = codeOf(() => {
        clock.advanceBy(-1);
      });
    }, 1);

    clock.advanceBy(1);

    expect(rejected).toBe("REENTRANT_ADVANCE");
  });

  it("re-entrant runAll inside a runAll callback is rejected too", () => {
    const clock = createFakeClock();
    let rejected: KernelErrorCode | "not a KernelError" | undefined;
    clock.setTimeout(() => {
      rejected = codeOf(() => {
        clock.runAll();
      });
    }, 1);

    clock.runAll();

    expect(rejected).toBe("REENTRANT_ADVANCE");
  });

  it("scheduling and clearing timers inside callbacks is still allowed", () => {
    const clock = createFakeClock();
    const fired: string[] = [];
    clock.setTimeout(() => {
      const nested = clock.setTimeout(() => fired.push("cleared"), 5);
      clock.setTimeout(() => fired.push("kept"), 5);
      clock.clearTimeout(nested);
    }, 1);

    clock.advanceBy(10);

    expect(fired).toEqual(["kept"]);
  });

  it("now() never decreases across advances, even with failing callbacks", () => {
    const clock = createFakeClock();
    const readings: number[] = [];
    clock.setTimeout(() => {
      readings.push(clock.now());
      throw new Error("callback failure");
    }, 10);

    expect(() => {
      clock.advanceBy(100);
    }).toThrow("callback failure");
    readings.push(clock.now());
    clock.advanceBy(100);
    readings.push(clock.now());

    expect(readings).toEqual([10, 10, 110]);
  });
});
