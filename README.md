# Full Steam Quest

A 3D train learning game for kids aged 8 to 10. Drive to the platform, answer a question to load freight, deliver it, earn upgrades.

- `game.html` is the game source (also published as a Claude artifact).
- `python3 build.py [base-url]` writes the standalone site to `docs/`.
- `node test.mjs file://$PWD/docs/index.html` runs a headless Chrome smoke test.

## Real-railroad rules in the game

- Three-light signals before each station: red until the signal check is answered, then green (clear) or yellow (be ready to stop at the next station), red again behind the train. Dark when no train is near.
- Crossing whistle: long, long, short, long, started at the W post. The cab panel shows the code as it is sounded.
- A loaded train brakes more slowly than an empty one, and the air brakes take a moment to set and release.
- Steam engines need firing: Stoke fire raises boiler pressure, pulling uses it, and the safety valve blows off when the boiler is full.
- A run report after each delivery gives up to three stars and one railroad fact.
- Helpers has an "Arcade extras" switch for the turbo boost, sky fireworks, dinosaur, volcano and whale. It is off in a new game and stays on for saves made before this change.
