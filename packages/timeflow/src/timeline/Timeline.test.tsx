import { describe, expect, it } from "vitest";
import { createTestHost, mount } from "@tv-ui/adapter-test";
import { List, Focusable } from "@tv-ui/component";
import { Timeline, TimelineSkeleton, type TimelineControl, type TimelineEntry } from "./Timeline";

const day = (d: number) => new Date(2026, 11, 22 + d).getTime();
const rows = [
  { id: "cinema", title: "In cinemas" },
  { id: "show", title: "A show", subtitle: "Season 2" },
];
// Day 0: two releases, stacked; day 3: one; the show on days 1 and 8.
const items: TimelineEntry[] = [
  { id: "a", row: 0, start: day(0), end: day(0), title: "Alpha" },
  { id: "b", row: 0, start: day(0), end: day(0), title: "Bravo" },
  { id: "c", row: 0, start: day(3), end: day(3), title: "Charlie", image: "c.jpg" },
  { id: "e1", row: 1, start: day(1), end: day(1), title: "Episode 1" },
  { id: "e2", row: 1, start: day(8), end: day(8), title: "Episode 2" },
];

const base = { rows, from: day(0), to: day(90), now: day(0) + 10 * 3_600_000, width: 1600, height: 700 };

describe("timeline", () => {
  it("starts on the first item from today, moves along lanes and rows with the arrows, and OK chooses", async () => {
    const host = createTestHost();
    const chosen: string[] = [];
    const focused: (string | number | undefined)[] = [];
    await mount(
      () => (
        <Timeline
          {...base}
          items={items}
          label="Upcoming"
          autofocus
          onSelect={(i) => chosen.push(String(i.id))}
          onFocusItem={(i) => focused.push(i?.id)}
        />
      ),
      host,
    );
    expect(focused[focused.length - 1]).toBe("a");
    expect(host.key("down")).toBe(true);
    expect(focused[focused.length - 1]).toBe("b");
    host.key("down");
    expect(focused[focused.length - 1]).toBe("e1");
    host.key("right");
    expect(focused[focused.length - 1]).toBe("e2");
    host.key("up");
    // Up keeps the day: the nearest item of the row above to day 8 is Charlie (day 3).
    expect(focused[focused.length - 1]).toBe("c");
    host.key("left");
    expect(focused[focused.length - 1]).toBe("a");
    host.key("enter");
    expect(chosen).toEqual(["a"]);
    expect(host.spoken.some((s) => s.includes("A show, Episode 1"))).toBe(true);
  });

  it("hands an arrow with nowhere to go to the list around it", async () => {
    const host = createTestHost();
    const { root } = await mount(
      () => (
        <List orientation="vertical">
          <Focusable width={100} height={50} label="Above" />
          <Timeline {...base} items={items} autofocus />
        </List>
      ),
      host,
    );
    expect(host.focused()?.props.label).toContain("Alpha");
    expect(host.key("up")).toBe(true);
    expect(host.focused()?.props.label).toBe("Above");
    expect(root).toBeDefined();
  });

  it("keeps the focus on the same item when the data comes again as new objects", async () => {
    const host = createTestHost();
    let control: TimelineControl | undefined;
    const { createSignal } = await import("solid-js");
    const [data, setData] = createSignal<readonly TimelineEntry[]>(items);
    await mount(() => <Timeline {...base} items={data()} autofocus control={(c) => (control = c)} />, host);
    host.key("right");
    expect(control!.focused()?.id).toBe("c");
    setData(items.map((i) => ({ ...i, title: i.title + " (vi)" })));
    host.advance(16);
    expect(control!.focused()?.id).toBe("c");
    expect(control!.focused()?.title).toBe("Charlie (vi)");
  });

  it("draws only the weeks near the view, and the skeleton lays the ruler out the same", async () => {
    const many: TimelineEntry[] = Array.from({ length: 90 }, (_, d) => ({
      id: d,
      row: 0,
      start: day(d),
      end: day(d),
      title: `Day ${d}`,
    }));
    const { root } = await mount(() => <Timeline {...base} items={many} />);
    const titles = () => {
      const out: string[] = [];
      const walk = (n: typeof root) => {
        if (typeof n.text === "string" && n.text.startsWith("Day ")) out.push(n.text);
        n.children.forEach(walk);
      };
      walk(root);
      return out;
    };
    expect(titles().length).toBeGreaterThan(5);
    expect(titles().length).toBeLessThan(30);
    const sk = await mount(() => (
      <TimelineSkeleton from={base.from} to={base.to} now={base.now} width={base.width} height={base.height} />
    ));
    expect(sk.root.get("width")).toBe(1600);
  });
});
