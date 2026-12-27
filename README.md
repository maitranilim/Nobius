# Nobius

## The Mineral Sea

[![World checks](https://github.com/maitranilim/Nobius/actions/workflows/world.yml/badge.svg)](https://github.com/maitranilim/Nobius/actions/workflows/world.yml) [![Android build](https://github.com/maitranilim/Nobius/actions/workflows/android-build.yml/badge.svg)](https://github.com/maitranilim/Nobius/actions/workflows/android-build.yml)

Nobius is a 360° alien-world exploration experience with relaxing visuals, spatial audio and small things to discover.

The repository contains two related experiences:

- **`world/`** — a WebGL browser world with nine locations, reactive landmarks, day/night lighting, spatial audio, route navigation and a radio relay puzzle.
- **`app/`** — the Android application that started the project, with its own build workflow.

The browser world is the part to open first if you want to see the interaction design.

## Start with the browser world

Serve the repository root locally:

```bash
python3 -m http.server 8080
```

Then open:

```text
http://localhost:8080/world/
```

Use headphones if you can. Click or tap once to let the browser start sound.

Drag to look around, scroll to zoom, use the arrow keys to turn and select a destination from the route bar. **Night** changes the lighting pass. **Hide controls** gives you a clean view. Press **B** to toggle bloom on compatible hardware and **F** to show the frame rate.

## Places to explore

| Location | Try this |
| --- | --- |
| Amber Shelf | Call the sky rays and watch the wind vanes respond. |
| Salt Basin | Touch the crystals and send a resonant pulse through the rings. |
| Stormfront | Touch the cloud eye, follow the strike and turn towards the approaching train. |
| Eastern Rim | Raise the telescope from the observatory. |
| Echo Vault | Wake the gate and change its resonance. |
| Drift Yard | Start the turbine and scatter sparks from the bearing. |
| Signal Ridge | Match the sockets, transmit and wait for the station reply. |
| Violet Spring | Tap the pool and follow the ripples. |
| Lumen Vale | Move across the flowers or touch the moss to lift the pollen. |

## What I cared about

The world is built to reward wandering rather than push the user through a checklist.

That means the controls have to stay quiet, the locations have to be distinct and the reactions have to happen close to the thing the user touched. The browser version also keeps a procedural terrain fallback, so missing optional ground maps do not turn the scene into a blank page.

## Technical notes

- The scene uses Three.js r160 and WebGL.
- `acoustics.js` owns the spatial mix and source cleanup.
- `landmarks.js` keeps the route interactions together.
- `stormfront.js` contains the heavier weather and train sequence.
- `check.mjs` covers syntax, finite transforms, terrain continuity, motion, reduced motion, audio scheduling and cleanup.
- `pack.mjs` creates a standalone offline edition and verifies the pinned Three.js file before packaging it.

## Build the standalone edition

You need Node.js 20 or newer and a local copy of `three@0.160.0`.

From the repository root:

```bash
npm install --ignore-scripts --prefix .world-deps three@0.160.0
node world/check.mjs .world-deps/node_modules/three
node world/pack.mjs .world-deps/node_modules/three Nobius-Neon-Divide.html
```

Use a new output path when packaging. The generated edition starts at Stormfront, works offline and accepts a URL fragment to choose the starting zone.

## Verification

GitHub Actions runs the Node checks, builds the offline edition and opens Stormfront in Chrome on pushes and pull requests. The Android build has its own workflow.

The web world is still best evaluated on the target device: use **F** for the frame rate, test both light settings, check mute during a strike and verify that switching zones does not leave an audio source playing.

## Why this project is here

Nobius is where I let the frontend become a place instead of a page.
