# KANPUR – The City of Dreams

A browser game set around Ghanta Ghar, Kanpur Central and Shree Jhandeshwar Maharaj Mandir.

## Run

Double-click `start.bat`, then play at http://localhost:5190/. Nothing needs to be installed. Keep the black window open while playing.
Opening `index.html` directly as a file will not work, because browsers block modules loaded that way.

With Node.js you can instead use `npm install` and `npm run dev`. This Vite setup has **not been tested**; Node was not available on the machine where the game was built.

## Controls

| Key | Action |
| --- | --- |
| W A S D, mouse | Move or drive, look |
| Shift / Space | Sprint / jump, handbrake |
| E / F | Enter or exit a vehicle / talk, eat, ring the bell |
| V / H / L | Camera / horn / headlights |
| M / Esc | Map / pause |

## What is real and what is not

- Roads, railway tracks, platforms and mapped building outlines come from OpenStreetMap.
- The clock tower, the temple and the buildings beside the temple were modelled by hand after looking at public Street View. No Google imagery or map tile is included in the game.
- Most other buildings are generated to fill the gaps between mapped ones. Their shops, names and heights are invented.
- The city-side front of Kanpur Central, and building backs and exact dimensions, are approximations.

## Code

`src/main.js` runs the game loop. Other folders: `world`, `buildings`, `environment`, `rendering`, `physics`, `vehicles`, `traffic`, `characters`, `npc`, `missions`, `audio`, `ui`, `core`.

## Credits

- Map data © OpenStreetMap contributors, ODbL: https://www.openstreetmap.org/copyright
- Textures: Poly Haven, CC0
- three.js r170, MIT. Rapier 0.14, Apache-2.0. Licence files are in `vendor`.
