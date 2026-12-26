import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostGestureTarget } from "@tv-ui/base";
import { createTestHost, mount } from "@tv-ui/adapter-test";
import { createSignal } from "solid-js";
import { Box, List, Focusable, Text } from "@tv-ui/component";
import { darkTheme } from "@tv-ui/component";
import {
  Timeline,
  TimelineSkeleton,
  itemPadding,
  timelineLayout,
  type TimelineControl,
  type TimelineEntry,
  type TimelineItemTitle,
} from "./Timeline";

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
    const [data, setData] = createSignal<readonly TimelineEntry[]>(items);
    await mount(() => <Timeline {...base} items={data()} autofocus control={(c) => (control = c)} />, host);
    host.key("right");
    expect(control!.focused()?.id).toBe("c");
    setData(items.map((i) => ({ ...i, title: i.title + " (vi)" })));
    host.advance(16);
    expect(control!.focused()?.id).toBe("c");
    expect(control!.focused()?.title).toBe("Charlie (vi)");
  });

  it("an item keeps the same padding on every side, its text wrapped inside it and centered top to bottom", async () => {
    const withLine: TimelineEntry[] = [
      { id: "c", row: 0, start: day(0), end: day(0), title: "CoComelon: The Movie", subtitle: "2026", image: "c.jpg" },
      { id: "d", row: 0, start: day(1), end: day(1), title: "No poster" },
    ];
    const { root } = await mount(() => <Timeline {...base} items={withLine} />);
    type N = typeof root;
    const find = (text: string): N | undefined => {
      let out: N | undefined;
      const walk = (n: N) => {
        // A cut text holds its line breaks and ends with an ellipsis: found by its start.
        if (typeof n.text === "string" && n.text.replace(/\s+/g, " ").startsWith(text)) out = n;
        n.children.forEach(walk);
      };
      walk(root);
      return out;
    };
    const L = timelineLayout(darkTheme);
    const pad = itemPadding(darkTheme);
    const h = L.laneHeight - 2 * L.gap;
    const w = L.dayWidth - 2 * L.gap;

    const title = find("CoComelon")!;
    const column = title.parent!;
    const item = column.parent!;
    expect(item.get("width")).toBeCloseTo(w, 5);
    expect(item.get("height")).toBe(h);
    const picture = item.children.find((n) => n !== column)!;
    const pw = picture.get("width") as number;
    const ph = picture.get("height") as number;
    // The picture: `pad` from the item's left, at least `pad` above and below it, centered.
    expect(picture.get("x")).toBe(pad);
    expect(picture.get("y")).toBe(Math.round((h - ph) / 2));
    expect(picture.get("y") as number).toBeGreaterThanOrEqual(pad);
    expect(h - (picture.get("y") as number) - ph).toBeGreaterThanOrEqual(pad);
    // The text: `pad` after the picture and before the item's right edge, centered in the item's inside.
    expect(column.get("x")).toBe(pad + pw + pad);
    expect((column.get("x") as number) + (column.get("width") as number) + pad).toBeCloseTo(w, 5);
    expect(column.get("y")).toBe(pad);
    expect(column.get("height")).toBe(h - 2 * pad);
    expect(column.get("justify")).toBe("center");
    expect(title.get("width")).toBe(column.get("width"));
    expect(title.props.maxLines).toBe(2);
    const line = find("2026")!;
    expect(line.parent).toBe(column);
    expect(line.props.maxLines).toBe(1);

    // Without a picture the text starts `pad` in, and has three lines.
    const plain = find("No poster")!;
    expect(plain.parent!.get("x")).toBe(pad);
    expect(plain.props.maxLines).toBe(3);
  });

  it("itemTitle draws each item's title, active on the focused item alone, and follows new data in place", async () => {
    const [data, setData] = createSignal<TimelineEntry[]>(items);
    let made = 0;
    const seen = new Map<string, TimelineItemTitle>();
    const { host } = await mount(() => (
      <Timeline
        {...base}
        items={data()}
        autofocus
        itemTitle={(title) => {
          made++;
          seen.set(title.text, title);
          return <Text width={title.width}>{(title.active ? "> " : "") + title.text}</Text>;
        }}
      />
    ));
    const active = () => [...seen.values()].filter((t) => t.active).map((t) => t.text);
    expect(active()).toEqual(["Alpha"]);
    expect(seen.get("Alpha")!.lines).toBe(3);
    host.key("down");
    host.advance(400);
    expect(active()).toEqual(["Bravo"]);
    const count = made;
    setData(items.map((i) => ({ ...i, title: i.title + " (vi)" })));
    host.advance(16);
    expect(active()).toEqual(["Bravo (vi)"]);
    expect(made).toBe(count);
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

  it("bleed: the days scroll past its box on each side, its range and the focus kept to the box; beside the names' column only at its end", async () => {
    type Node = Awaited<ReturnType<typeof mount>>["root"];
    const walk = (n: Node, out: Node[] = []) => (out.push(n), n.children.forEach((c) => walk(c, out)), out);
    // The clip boxes the timeline draws in (an item's own clip box, inside them, left out).
    const clips = (n: Node, out: Node[] = []): Node[] => {
      if (n.get("clip") === true) out.push(n);
      else n.children.forEach((c) => clips(c, out));
      return out;
    };
    // A phone's timeline: no names' column, 3 days of 200 in its 600-pixel box, 40 of bleed on each side.
    let control: TimelineControl | undefined;
    const { root } = await mount(() => (
      <Timeline
        {...base}
        items={items}
        width={600}
        labelWidth={0}
        dayWidth={200}
        bleed={40}
        control={(c) => (control = c)}
      />
    ));
    // The ruler's and the days' clip boxes reach 40 past the box on each side.
    expect(clips(root).map((n) => [n.get("x") ?? 0, n.get("width")])).toEqual([
      [-40, 680],
      [-40, 680],
    ]);
    // Their content starts at the box: the first day at its left edge at rest.
    for (const c of clips(root)) expect(c.children[0]!.get("x")).toBe(40);
    // The range is the box's: scrolled to its end, the last day ends at the box's right edge.
    expect(control!.scroll().maxX).toBe(90 * 200 - 600);
    // The fourth day, past the box, is drawn under the right bleed.
    const texts = walk(root)
      .map((n) => n.text)
      .filter(Boolean);
    expect(texts).toContain(String(new Date(day(3)).getDate()));
    // The skeleton lays it out the same.
    const sk = await mount(() => (
      <TimelineSkeleton
        from={base.from}
        to={base.to}
        now={base.now}
        width={600}
        height={700}
        labelWidth={0}
        dayWidth={200}
        bleed={40}
      />
    ));
    expect(clips(sk.root).map((n) => [n.get("x") ?? 0, n.get("width")])).toEqual([
      [-40, 680],
      [-40, 680],
    ]);
    // With a names' column the days never pass under it: only the end bleeds.
    const named = await mount(() => (
      <Timeline {...base} items={items} width={800} labelWidth={160} bleed={{ start: 40, end: 30 }} />
    ));
    expect(clips(named.root).map((n) => [n.get("x") ?? 0, n.get("width")])).toEqual([
      [160, 670],
      [0, 160],
      [160, 670],
    ]);
  });

  it("tells the item at a point of the stage, with bleed and a names' column, and none off the items", async () => {
    let control: TimelineControl | undefined;
    const layout = timelineLayout(darkTheme, { labelWidth: 0, dayWidth: 200 });
    const place = (props: { labelWidth: number; bleed: number }) =>
      mount(() => (
        <Box x={64} y={100}>
          <Timeline {...base} {...props} items={items} dayWidth={200} control={(c) => (control = c)} />
        </Box>
      ));
    // The middle of a lane on a day: the page's place, the ruler, then the first row's lanes.
    const at = (left: number, d: number, lane: number, band = 0) =>
      control!.itemAt(64 + left + d * 200 + 100, 100 + layout.ruler + band + (lane + 0.5) * layout.laneHeight)?.id;
    await place({ labelWidth: 160, bleed: 0 });
    expect(at(160, 0, 0)).toBe("a");
    expect(at(160, 0, 1)).toBe("b");
    expect(at(160, 3, 0)).toBe("c");
    expect(at(160, 2, 0)).toBeUndefined();
    // Over the names' column and the ruler.
    expect(control!.itemAt(70, 100 + layout.ruler + 20)).toBeUndefined();
    expect(control!.itemAt(64 + 260, 110)).toBeUndefined();
    // Scrolled two days on, and with the days running under the page's insets.
    control!.scrollToDay(day(2), true);
    expect(at(160, 1, 0)).toBe("c");
    await place({ labelWidth: 0, bleed: 40 });
    expect(at(0, 3, 0, layout.band)).toBe("c");
  });

  describe("axis lock", () => {
    afterEach(() => vi.restoreAllMocks());
    // Many rows, so the timeline scrolls both ways.
    const manyRows = Array.from({ length: 20 }, (_, i) => ({ id: i, title: `Row ${i}` }));
    const spread: TimelineEntry[] = manyRows.map((r, i) => ({
      id: `i${i}`,
      row: i,
      start: day(i),
      end: day(i),
      title: `Item ${i}`,
    }));
    const setup = async (axisLock?: boolean) => {
      const host = createTestHost();
      let gesture: HostGestureTarget | undefined;
      Object.assign(host, {
        gestureTarget: (_node: unknown, t: HostGestureTarget) => {
          gesture = t;
          return () => {};
        },
      });
      vi.spyOn(performance, "now").mockImplementation(() => host.time);
      let control: TimelineControl | undefined;
      await mount(
        () => <Timeline {...base} rows={manyRows} items={spread} axisLock={axisLock} control={(c) => (control = c)} />,
        host,
      );
      const scroll = () => control!.scroll();
      expect(scroll().maxX).toBeGreaterThan(0);
      expect(scroll().maxY).toBeGreaterThan(0);
      const wheel = (deltaX: number, deltaY: number, shift = false) => {
        host.advance(16);
        gesture!.onWheel!({ x: 400, y: 300, deltaX, deltaY, shift, ctrl: false, alt: false, meta: false });
      };
      const pointer = (x: number, y: number, pointerType: "mouse" | "touch") => ({ id: 1, x, y, pointerType });
      return { host, gesture: () => gesture!, scroll, wheel, pointer, control: () => control! };
    };

    it("a mouse drag that starts along the days moves the days alone, however it turns", async () => {
      const { host, gesture, scroll, pointer } = await setup();
      const g = gesture();
      g.onDown!(pointer(800, 400, "mouse"));
      host.advance(16);
      g.onMove!(pointer(780, 397, "mouse"));
      host.advance(16);
      g.onMove!(pointer(700, 300, "mouse"));
      expect(scroll().x).toBe(100);
      expect(scroll().y).toBe(0);
      host.advance(200);
      g.onUp!(pointer(700, 300, "mouse"), false);
      // A new drag chooses again: this one down the rows.
      g.onDown!(pointer(700, 400, "mouse"));
      host.advance(16);
      g.onMove!(pointer(690, 340, "mouse"));
      host.advance(16);
      g.onMove!(pointer(640, 300, "mouse"));
      expect(scroll().x).toBe(100);
      expect(scroll().y).toBe(100);
      g.onUp!(pointer(640, 300, "mouse"), true);
    });

    it("a diagonal touch flick moves one axis, and so does its fling", async () => {
      const { host, gesture, scroll, pointer } = await setup();
      const g = gesture();
      g.onDown!(pointer(800, 600, "touch"));
      for (let i = 1; i <= 6; i++) {
        host.advance(16);
        g.onMove!(pointer(800 - i * 30, 600 - i * 22, "touch"));
      }
      host.advance(16);
      expect(scroll().x).toBeGreaterThan(0);
      expect(scroll().y).toBe(0);
      g.onUp!(pointer(620, 468, "touch"), false);
      const x = scroll().x;
      host.advance(1000);
      expect(scroll().x).toBeGreaterThan(x);
      expect(scroll().y).toBe(0);
    });

    it("a trackpad swipe keeps its axis through its momentum, a rest starts a new gesture, and Shift goes along the days", async () => {
      const { host, scroll, wheel } = await setup();
      wheel(0, 3);
      wheel(1, 6);
      wheel(2, 8);
      expect(scroll().y).toBe(17);
      // Turning sideways, and the momentum tail after the fingers lift: the rows alone.
      wheel(30, 10);
      for (let i = 0; i < 20; i++) wheel(4, 2);
      expect(scroll().x).toBe(0);
      expect(scroll().y).toBe(67);
      host.advance(300);
      wheel(40, 2);
      expect(scroll().x).toBe(40);
      expect(scroll().y).toBe(67);
      host.advance(300);
      // A mouse wheel with Shift: along the days.
      wheel(0, 100, true);
      expect(scroll().x).toBe(140);
      expect(scroll().y).toBe(67);
    });

    it("axisLock={false} lets a gesture move both axes", async () => {
      const { scroll, wheel } = await setup(false);
      wheel(30, 20);
      expect(scroll()).toMatchObject({ x: 30, y: 20 });
    });
  });
});
