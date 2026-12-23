// @js-stack/timeflow: the framework-agnostic core of TimeFlow. Plain functions and plain data: no UI
// framework, no DOM, no renderer.

/** A moment in time, in milliseconds since the Unix epoch (what `Date.now()` returns). */
export type Time = number;

export * from "./time-scale";
export * from "./days";
export * from "./schedule";
export * from "./lanes";
export * from "./window";
export * from "./navigation";
export * from "./axis-lock";
