import { describe, expect, it } from "vitest";
import { chooseAxis, wheelAxisLock } from "./axis-lock";

describe("axis lock", () => {
  it("chooses the axis of a movement once it is long enough and one axis clearly leads", () => {
    expect(chooseAxis(5, 2)).toBeUndefined();
    expect(chooseAxis(12, 3)).toBe("x");
    expect(chooseAxis(-2, -10)).toBe("y");
    // Nearly diagonal: waits, then takes the larger once the gesture has gone 3 slops.
    expect(chooseAxis(10, 9)).toBeUndefined();
    expect(chooseAxis(20, 18)).toBe("x");
    expect(chooseAxis(17, -18)).toBe("y");
  });

  it("keeps a wheel gesture on its axis, its momentum tail included, until the wheel rests", () => {
    const lock = wheelAxisLock();
    // A trackpad's first small deltas are kept until they tell the axis, then given back along it.
    expect(lock.wheel(3, 1, 0)).toEqual({ dx: 0, dy: 0 });
    expect(lock.wheel(4, 2, 10)).toEqual({ dx: 0, dy: 0 });
    expect(lock.wheel(5, 1, 20)).toEqual({ dx: 12, dy: 0 });
    expect(lock.axis()).toBe("x");
    // The swipe turns diagonal, then the momentum events: still along the days.
    expect(lock.wheel(6, 9, 30)).toEqual({ dx: 6, dy: 0 });
    let t = 30;
    for (let i = 0; i < 40; i++) expect(lock.wheel(1, 4, (t += 16)).dy).toBe(0);
    // A rest longer than `idle` ends it: the next gesture chooses again.
    expect(lock.wheel(0, 40, t + 200)).toEqual({ dx: 0, dy: 40 });
    expect(lock.axis()).toBe("y");
    expect(lock.wheel(30, 2, t + 216)).toEqual({ dx: 0, dy: 2 });
  });

  it("takes a mouse wheel's notch at once, and starts again after reset", () => {
    const lock = wheelAxisLock();
    expect(lock.wheel(0, 100, 0)).toEqual({ dx: 0, dy: 100 });
    lock.reset();
    expect(lock.wheel(100, 0, 10)).toEqual({ dx: 100, dy: 0 });
  });
});
