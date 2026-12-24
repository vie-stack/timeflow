# TimeFlow

A timeline library for TV apps and the web: a TV guide (channels by time) first, then a calendar and a
resource scheduler on the same core. Drawn on a canvas by [tv-ui](https://github.com/vie-stack/tv-ui) on
@js-stack/renderer, driven by a remote control, a mouse or a finger.

| Package              | What it holds                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `@js-stack/timeflow` | The framework-agnostic core: time scale and zoom, schedule index, lanes, 2D windowing, range loading, focus moves. |
| `@tv-ui/timeflow`    | The components on the tv-ui kit (Solid 2): a day timeline (`Timeline`) first, then the TV guide.                   |

Status: early. The core and the day timeline are on `main`; a TV guide is prototyped and benchmarked on the
`bench/epg` branch.

## Day timeline

`Timeline` (`@tv-ui/timeflow`, also `@tv-ui/timeflow/timeline`) lays items out on the days they touch: a
ruler of days along the top with today marked, the rows' names in a narrow column (7 times the body text by
default, each name at the top of its row, a line between rows; or, with `labelWidth={0}`, in a band over each
row, for a phone), each row as tall as its stacked lanes, and the items of a day that overlap stacked in lanes. It is one focusable:
the arrows run along a lane and through the lanes and rows (Up and Down keep the day), OK chooses the
focused item, and an arrow with nowhere to go goes on to the list around it. A mouse or a finger drags it
both ways and flings it; the wheel scrolls it (along the days when its rows all show, or with Shift).
Each gesture scrolls one axis, the one its first movement takes, until the finger or the button lifts or the
wheel rests, a trackpad's momentum included: a swipe along the days never moves the rows (`axisLock={false}`
lets it move both). Only
the weeks and rows near the view are made.

```tsx
import { Timeline } from "@tv-ui/timeflow";

<Timeline
  rows={[{ id: "cinema", title: "In cinemas" }]}
  items={[{ id: "m1", row: 0, start: release, end: release, title: "A movie", image: posterUrl }]}
  from={today}
  to={addDays(today, 90)}
  width={1600}
  height={640}
  autofocus
  onSelect={(item) => open(item.id)}
/>;
```

A timeline placed inside a page's side inset can run to the screen's edges, as a row of cards does: with
`bleed={inset}` (or `{ start, end }`) the days scroll that far past its box on each side, so what scrolls past
shows under the inset, while at rest the first day starts at the box and, scrolled to its end, the last day
ends at it; the focused item is still brought inside the box. Beside a column of names only the end bleeds.

`itemTitle` draws an item's title in place of the cut text: it gets the text, its `width` and `lines`, the `color` and
`active` (the item is focused with its look showing, or under the mouse), so a long title can scroll while active, as a
card's `titleMarquee()` does.

`TimelineSkeleton` draws the same layout while the data is on its way (it takes the same `bleed`). The core's day helpers
(`startOfDay`, `addDays`, `dayIndex`, `daySpan`, `parseDay`) and lane moves (`moveLaneFocus`) work without
it.

## Development

```bash
git clone --recurse-submodules https://github.com/vie-stack/timeflow.git
cd timeflow
pnpm vendor     # builds @js-stack/renderer and @tv-ui/* from vendor/tv-ui (not on npm yet)
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

See [AGENTS.md](AGENTS.md) for the layout, the commands and the rules.

## License

Every package is dual licensed: [AGPL-3.0-only](LICENSE) for everyone, or a commercial license for
those who cannot meet the AGPL-3.0's terms (for example in a closed-source app or service). See
[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md). Contributions are accepted under the terms in
[CONTRIBUTING.md](CONTRIBUTING.md).
