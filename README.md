# Full Steam Quest

A free, open-source 3D train learning game for kids aged 8 to 10. Drive to the platform, answer a question to load freight, deliver it, earn upgrades.

**Play it:** https://fullsteamquest.com/ · **For grown-ups:** https://fullsteamquest.com/parents.html

## Open source, no tracking

The point of publishing the code is that a parent can see exactly what their kid is playing.

- The whole game is one file, `game.html`. Every question a kid can be asked is in it as plain text, along with every rule and setting.
- The game code makes no network requests: no `fetch`, no `XMLHttpRequest`, no `sendBeacon`, no sockets, no cookies. Search the file to check.
- The site is built with analytics off (see "Anonymous play counts" below for the one optional switch and exactly what it would send). `node test-devices.mjs` fails if the built site sets a cookie or makes any request to another site.
- No ads, no purchases, no accounts, no chat, and no links out of the game except the one to the grown-ups page.
- Core subjects are on by default. One Helpers switch ("Traditional core subjects") can be turned off to also mix in Bible verses. Those are in the source too.

Licensed under the [MIT License](LICENSE): free to read, copy, change and host yourself. The bundled `docs/three.min.js` is three.js r128 (MIT, © three.js authors) and the fonts in `docs/fonts/` are Barlow and Barlow Condensed (SIL Open Font License).

## Working on it

- `game.html` is the game source (also published as a Claude artifact).
- `home.html` is the home page source.
- `python3 build.py [base-url]` writes the site to `docs/`: `index.html` (home page), `play.html` (the game), `404.html`, `robots.txt` and `sitemap.xml`. Screenshots for the home page live in `docs/img/`.
- `node test.mjs file://$PWD/docs/play.html` runs a headless Chrome smoke test.
- `node test-devices.mjs [screenshot-dir]` serves `docs/` on a local port and checks it at Chromebook (1366x768), iPad landscape (1024x768), iPad portrait (768x1024), iPhone portrait (390x844), iPhone landscape (844x390), small phone portrait (360x640) and small phone landscape (667x375) sizes with touch input: 0 JS errors, nothing clipped or overlapping on the start, driving and quiz views, 44px touch targets, all 23 engines build, no cookies, and no requests leaving the site. Run both tests after every build.
- `node test-run.mjs` is the motion soak test. It drives the built game on a virtual clock over the whole loop and both branches, forward and in reverse, at 60 and 30 frames a second and with dropped frames, and starts the passing freight at every spacing so the two trains meet at each diamond. It fails if any vehicle or the camera jumps, cars stretch or bunch, speed snaps, or the player's train comes within 0.25 m of the freight. `--quick` runs a shorter pass and `--full` a denser one.
- The test scripts use Google Chrome by default. Set `CHROME=/path/to/chrome-headless-shell` to run them in another Chromium build, for example when Chrome is busy.
- `docs/parents.html` is hand-written. `build.py` only rewrites its privacy paragraph (`<p id="privacy">`) and canonical link.

## Custom domain

The default build targets https://fullsteamquest.com/ and writes `docs/CNAME`. To host a copy somewhere else, point that domain's DNS at GitHub Pages first, then run `python3 build.py https://the-domain/` and push. That build puts the new address in every canonical link, the sitemap and the share tags. Building for a github.io address removes `docs/CNAME`. Saved games are per address, so progress does not carry from one address to another.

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
