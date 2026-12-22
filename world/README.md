# Nobius · The Mineral Sea

The world runs in a WebGL browser. Use headphones for the spatial mix. Click or tap once to allow the browser to start sound.

## Explore

Serve the repository root locally with `python3 -m http.server 8080`. Open [Stormfront](http://localhost:8080/world/#stormfront) or [the original Amber Shelf landing](http://localhost:8080/world/). Keep the files under `world/` together. This version uses the pinned Three.js r160 script and optional Poly Haven ground maps. The app retains its procedural terrain if those maps are unavailable.

Drag to look around, scroll to zoom, or use the arrow keys. Hold the scene for 350 ms, slide to a map point and release. Releasing away from the points leaves the map open for a tap. **M** opens the same map. Use **1–9** for direct flights or **[** and **]** to move in sequence. **Space** triggers the local interaction when the scene has focus. The signals counter records each zone you interact with in local browser storage. Use **N** for dark mode, **?** for shortcuts and **Esc** to dismiss panels or restore the HUD. **B** toggles the bloom pipeline on compatible hardware. **F** displays the frame rate. Gyro controls require a compatible touch device, a secure context and sensor access.

| Location | What to try |
| --- | --- |
| Amber Shelf | Call the sky rays. The wind vanes respond as the flock approaches. |
| Salt Basin | Touch the crystals to send a resonant pulse through the instrument rings. |
| Stormfront | Touch the cloud eye. Follow the strike into its reflection and turn towards the approaching train. |
| Eastern Rim | Use the telescope from the elevated observatory. |
| Echo Vault | Wake the gate to drive its mechanical aperture and change its resonance. |
| Drift Yard | Start the turbine to scatter sparks from the bearing. |
| Signal Ridge | Match the sockets, transmit, then close the relay to see the reply. |
| Violet Spring | Tap the pool and follow the ripples and spray from that point. |
| Lumen Vale | Move across the flowers or touch the moss to lift the pollen. |

## Build a standalone copy

Use Node.js 20 or newer and a local copy of the `three@0.160.0` npm package. Run these commands from the repository root. The temporary dependency directory can be removed after packaging.

```sh
npm install --ignore-scripts --prefix .world-deps three@0.160.0
node world/check.mjs .world-deps/node_modules/three
node world/pack.mjs .world-deps/node_modules/three Nobius-Neon-Divide.html
```

The packer verifies the Three.js file against the source page's integrity value, includes the upstream license and writes a new file. Use an unused output path. The standalone edition starts at Stormfront, works offline and uses the procedural ground material. The URL fragment overrides the start zone in both editions.

## Verification

The Node checks cover script syntax, continuity of the volume noise, basin placement, train motion, finite transforms, reduced motion, thunder scheduling and cleanup. They use an instrumented audio graph. To check playback on a device, compare the levels with **Audio**, turn away from the train, test mute during a strike, then switch zones and listen for lingering sources. Check the storm eye, reflection, relay and water controls in both light settings. Use **F** on the target device to measure performance.


## Production

Import the repository root into Vercel. The root configuration checks the scene, verifies the pinned Three.js build and serves only the standalone HTML from `dist`. The root URL opens Stormfront. Use the URL fragment after flying to share a particular zone.

The renderer follows display refresh. It monitors GPU frame time asynchronously when available and adjusts pixel ratio, cloud samples and multisampling in tiers. The target is 8.33 ms on a 120 Hz device. Software WebGL tests confirm interaction and rendering. Measure native performance with **F** on the target hardware.
