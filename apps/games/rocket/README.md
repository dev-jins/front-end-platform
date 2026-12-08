# rocket

"Rocket" crash game client: the Rock design (`Rock/index.html`) ported onto the crash session. `@fep/game-core/crash`
owns the round (session, store, intents); this app is the game's skin. No Pixi: the flight is DOM + canvas 2D.
Implementation notes: `docs/rocket-implementation.html`.

```sh
bun run serve:rocket   # http://localhost:4310 — dev mock, no backend needed
```

## Layout

| Folder           | What                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `src/ui/`        | `rocket-game.tsx`: the game — layout, scene mount, round events, toasts, which dialog is open. Renders on store changes only |
| `src/ui/components/` | Everything it renders: `header`, `history-rail`, `toasts`, `icon`, and folders `bet-slip/`, `live-bets/` (one file per tab and row), `dialogs/`, `stage/` |
| `src/scene/`     | `createRocketScene`: curve, rocket sprite, particles, pins, multiplier and countdown text, every frame |
| `src/round/`     | `watchRound`: store updates → round moments (open, launch, cash-out, crash) for the scene and the UI   |
| `src/sound/`     | WebAudio synth sounds from the prototype, off by user setting                                          |
| `src/rocket.css` | The prototype's stylesheet, verbatim (Biome lint off for it); port adjustments at the end              |
| `public/assets/` | Rocket sprite, background, logos, avatars                                                              |

The scene uses `@fep/renderer/crash/frame` (Pixi-free frame math), not `@fep/renderer/crash`, which would bundle Pixi.

## Launch config (`src/launch/`)

The URL the lobby opens picks the transport; nothing else in the app knows which one runs.

| URL                                | Transport                                     | Needs                                    |
| ---------------------------------- | --------------------------------------------- | ---------------------------------------- |
| `?launchToken=…`                   | gateway (`createGatewayCrashTransport`)       | `VITE_GATEWAY_URL` (`&gatewayUrl=` overrides it in dev builds only) |
| `?sessionKey=…` (`&demo=1`)        | Provider A direct (`createDirectCrashTransport`) | `VITE_API_URL` (`&testApiHost=` overrides it in dev builds only, as Provider A's develop launch links carry it); ids, limits, capabilities from `src/config/provider-a-game-config.ts` (placeholders, TODO) |
| nothing                            | dev mock                                      | dev build only — a production build errors instead of showing fake money |

Against the Provider A develop API (`bun run serve:rocket`), with the URL-encoded `code` of a `crashtest` session:

```
http://localhost:4310/?sessionKey=<url-encoded session key>&sn=crashtest&lang=ru&homeUrl=&fs=1&testApiHost=https%3A%2F%2Fdevelop.api.altente.net
```

## Dev mock (`src/dev/create-dev-crash-transport.ts`)

100 generated rounds (5 s countdown, curve doubling every 7 s, random crash points up to 50x, a few other players
betting and cashing out), replayed by `createMockCrashTransport`. Bets, cancels and cash-outs are answered against the
same clock: cash-out pays at the curve's multiplier, too late after the crash. Not simulated: auto cash-out ("Cash out
at" is sent but never triggers), settle events for the player's own bets, top wins, more than one lane.

```sh
bun nx test rocket --coverage
```
