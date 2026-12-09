# Full Steam Quest

A 3D train learning game for kids. Drive to the platform, answer a question to load freight, deliver it, earn upgrades.

- `game.html` is the game source (also published as a Claude artifact).
- `python3 build.py [base-url]` writes the standalone site to `docs/`.
- `node test.mjs file://$PWD/docs/index.html` runs a headless Chrome smoke test.
