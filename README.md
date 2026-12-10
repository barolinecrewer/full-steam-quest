# Full Steam Quest

A 3D train learning game for kids aged 8 to 10. Drive to the platform, answer a question to load freight, deliver it, earn upgrades.

- `game.html` is the game source (also published as a Claude artifact).
- `home.html` is the home page source.
- `python3 build.py [base-url]` writes the site to `docs/`: `index.html` (home page), `play.html` (the game), `404.html`, `robots.txt` and `sitemap.xml`. Screenshots for the home page live in `docs/img/`.
- `node test.mjs file://$PWD/docs/play.html` runs a headless Chrome smoke test.
- `node test-devices.mjs [screenshot-dir]` serves `docs/` on a local port and checks it at Chromebook (1366x768), iPad landscape (1024x768), iPad portrait (768x1024) and iPhone portrait (390x844) sizes with touch input: 0 JS errors, nothing clipped or overlapping on the start, driving and quiz views, 44px touch targets, all 23 engines build, no cookies, and no requests leaving the site. Run both tests after every build.
- `docs/parents.html` is hand-written. `build.py` only rewrites its privacy paragraph (`<p id="privacy">`) and canonical link.

## Custom domain

The default build targets the github.io address. To move to a custom domain, point its DNS at GitHub Pages first, then run `python3 build.py https://the-domain/` and push. That build writes `docs/CNAME` and puts the new address in every canonical link, the sitemap and the share tags. Building without an address removes `docs/CNAME` again. Saved games are per address, so progress made on the github.io address does not carry over.

## Anonymous play counts

Off by default. The game calls `trackEvent(name, props)` for four events and sends nothing unless a provider is set:

| Event | Props |
| --- | --- |
| `game_start` | `fresh`, `two_player`, `touch` |
| `question_answered` | `correct`, `first_try`, `hint`, `subject`, `level` |
| `delivery_complete` | `deliveries` |
| `train_switched` | `loco` (engine number), `owned` |

To turn it on, change `ANALYTICS['provider']` at the top of `build.py` and rebuild. That is the only switch.

- `'plausible'`: cookie-free page views plus the four events. Set `plausible_domain` (and `plausible_src` if Plausible gives the site its own script URL).
- `'cloudflare'`: cookie-free page views only. Cloudflare Web Analytics has no custom events, so the four events are dropped. Set `cloudflare_token`.

Rules that hold either way: no cookies, no local identifiers, no names or typed text. Props are limited to numbers, true/false and one short word. Browsers that send Do Not Track or Global Privacy Control load no analytics script. The build swaps the privacy paragraph on `parents.html` to match. The Claude artifact copy of `game.html` never sends anything, because only the standalone page sets the provider. `test-devices.mjs` expects the default (`'none'`) build, since it fails on any request that leaves the site.

Engine and shop items are saved by position, never by name, so display names can change without touching `dfr-save-v2` saves.

## Real-railroad rules in the game

- Three-light signals before each station: red until the signal check is answered, then green (clear) or yellow (be ready to stop at the next station), red again behind the train. Dark when no train is near.
- Crossing whistle: long, long, short, long, started at the W post. The cab panel shows the code as it is sounded.
- A loaded train brakes more slowly than an empty one, and the air brakes take a moment to set and release.
- Steam engines need firing: Stoke fire raises boiler pressure, pulling uses it, and the safety valve blows off when the boiler is full.
- A run report after each delivery gives up to three stars and one railroad fact.
- Helpers has an "Arcade extras" switch for the turbo boost, sky fireworks, dinosaur, volcano and whale. It is off in a new game and stays on for saves made before this change.
