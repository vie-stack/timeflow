// Axis lock: a gesture that starts along one axis scrolls that axis alone until it ends, so a drag, a
// fling or a trackpad's swipe along the days never also moves the rows, and the other way round. The
// axis is chosen once per gesture from its first movement: the larger one, once it clearly leads (by
// `ratio`) or the gesture has gone far enough that it must be chosen (`3 * slop`). Plain numbers in and
// out: the caller owns the pointer, the wheel events and the scroll.

/** An axis a gesture is locked to. */
export type Axis = "x" | "y";

export interface AxisLockOptions {
  /** How far (px) a gesture goes before its axis is chosen. Default 8. */
  slop?: number;
  /** How much the leading axis must lead the other to be chosen before `3 * slop`. Default 1.2. */
  ratio?: number;
  /** How long (ms) the wheel rests before its next event starts a new gesture; a trackpad's momentum events come closer than that, so they keep the axis. Default 180. */
  idle?: number;
}

/** The axis a movement of (`dx`, `dy`) from a gesture's start takes, or undefined while it is too short or too even to tell. */
export function chooseAxis(dx: number, dy: number, options: AxisLockOptions = {}): Axis | undefined {
  const slop = options.slop ?? 8;
  const ratio = options.ratio ?? 1.2;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const d = Math.hypot(ax, ay);
  if (d < slop) return undefined;
  if (ax >= ay * ratio) return "x";
  if (ay >= ax * ratio) return "y";
  if (d >= 3 * slop) return ax >= ay ? "x" : "y";
  return undefined;
}

/** A movement with the axis other than `axis` zeroed; nothing while no axis is chosen. */
export function alongAxis(axis: Axis | undefined, dx: number, dy: number): { dx: number; dy: number } {
  if (axis === "x") return { dx, dy: 0 };
  if (axis === "y") return { dx: 0, dy };
  return { dx: 0, dy: 0 };
}

/**
 * The wheel's lock: give it each wheel event's deltas (already turned the way the caller scrolls, Shift
 * included) and the time; it gives back the deltas to scroll, along the gesture's axis. The deltas of a
 * gesture whose axis is not chosen yet are kept and given back, along the axis, with the event that
 * chooses it, so none is lost. A rest longer than `idle` ends the gesture.
 */
export interface WheelAxisLock {
  wheel(dx: number, dy: number, time: number): { dx: number; dy: number };
  /** The current gesture's axis, if chosen. */
  axis(): Axis | undefined;
  /** Ends the current gesture now (a pointer pressed, the component gone). */
  reset(): void;
}

export function wheelAxisLock(options: AxisLockOptions = {}): WheelAxisLock {
  const idle = options.idle ?? 180;
  let axis: Axis | undefined;
  let last = -Infinity;
  let ax = 0;
  let ay = 0;
  const reset = () => {
    axis = undefined;
    ax = 0;
    ay = 0;
    last = -Infinity;
  };
  return {
    wheel(dx, dy, time) {
      if (time - last > idle) reset();
      last = time;
      if (axis) return alongAxis(axis, dx, dy);
      ax += dx;
      ay += dy;
      // A mouse's notch (one event of many pixels) chooses at once; a trackpad's first small deltas add up.
      axis = chooseAxis(ax, ay, options);
      if (!axis) return { dx: 0, dy: 0 };
      const out = alongAxis(axis, ax, ay);
      ax = 0;
      ay = 0;
      return out;
    },
    axis: () => axis,
    reset,
  };
}
