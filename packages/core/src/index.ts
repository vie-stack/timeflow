// @js-stack/timeflow: the framework-agnostic core of TimeFlow. Plain functions and plain data: no UI
// framework, no DOM, no renderer. The first modules (time scale, schedule, lanes, windowing, range
// loading, focus moves) are prototyped on the bench/epg branch; see AGENTS.md.

/** A moment in time, in milliseconds since the Unix epoch (what `Date.now()` returns). */
export type Time = number;
