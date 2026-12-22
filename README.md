# TimeFlow

A timeline library for TV apps and the web: a TV guide (channels by time) first, then a calendar and a
resource scheduler on the same core. Drawn on a canvas by [tv-ui](https://github.com/vie-stack/tv-ui) on
@js-stack/renderer, driven by a remote control, a mouse or a finger.

| Package              | What it holds                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `@js-stack/timeflow` | The framework-agnostic core: time scale and zoom, schedule index, lanes, 2D windowing, range loading, focus moves. |
| `@tv-ui/timeflow`    | The components on the tv-ui kit (Solid 2): the TV guide first.                                                     |

Status: early. The core and a TV guide are prototyped and benchmarked on the `bench/epg` branch.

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
