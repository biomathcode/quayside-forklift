# Quayside Forklift Simulation

[Open the simulation](https://biomathcode.github.io/quayside-forklift/)

![Quayside Forklift Simulation](docs/preview.png)

Quayside is a browser-based forklift operator training simulation. Use the supplied forklift to lift containers, work around obstacles, handle changing yard surfaces and ramps, and place each load in its assigned bay. All six scenarios are available from the shift selector.

| Shift | Terrain | Scenario |
| --- | --- | --- |
| **Intake lane** | Concrete | Pick up two containers and place them in ground-level bays. |
| **Switchback** | Concrete | Carry three loads through narrow storage lanes and around barriers. |
| **High stack** | Concrete | Unload a raised rack, place cargo on an elevated bay, and build a two-container stack in delivery order. |
| **Rain pier** | Wet tarmac | Brake early across standing puddles, clear a raised rack, and align a rotated bay. |
| **Gravel annex** | Gravel & pads | Manage rolling resistance across loose gravel lanes and build a two-tier stack on the north concrete pad. |
| **Steel wharf** | Steel ramp & deck | Climb the sloped steel ramp to stack cargo on the raised 0.85 m deck and rotate the upper rack load. |

## Operate the forklift

| Action | Keyboard | Touch |
| --- | --- | --- |
| Drive, reverse, and steer | W/A/S/D or arrow keys | Hold the arrows, or slide sideways while holding forward or reverse |
| Raise / lower forks | Q / E | Hold the fork buttons |
| Grab / place | Space | Grab / Place |
| Change camera | C | Camera button |
| Mute / unmute sound | M | Sound button |
| Restart shift | R | Restart shift |
| Pause or resume | Esc | Pause button |

Line up with the fork pockets and match the height shown on the yard and fork-height target marker. Stop or slow to a crawl before grabbing or placing a load. Raise for clearance before approaching an elevated bay, then lower to the indicated height. The yard map shows the forklift, terrain features, unplaced containers, and target bays. Camera modes include a north-facing yard view, a chase view, an overhead view, and a mast-mounted fork cam. Completing a shift awards 1–3 stars and records your personal best time locally.

## Digital twin telemetry

Open **Telemetry** during a shift, or **View telemetry** from its results. Review distance traveled, loaded distance, contacts, and average successful handling cycle. Exports are generated in the browser.

- **JSON** contains versioned `quayside.shift.telemetry` data. It includes stage bounds, obstacles, initial cargo and bay layout, the current forklift and cargo state, 5 Hz samples, and timestamped pickup, placement, contact, warning, and completion events.
- **CSV** contains time-series rows for position, yaw, speed, steering, lift, controls, carried cargo ID, and counters. Position and lift use meters, speed uses meters per second, yaw uses radians, and time uses simulation seconds. +Y points upward, +Z is forward at zero yaw, and positive yaw turns toward +X.
- The recorder retains the most recent 6,000 samples and 512 events per run. JSON reports the number of discarded records. Shift restart or selection starts a fresh recording. Export a run before leaving it. The browser stores completed shift indicators locally.

The simulation advances at 60 Hz independently of display refresh. Collision checks cover the forklift, forks, cargo, barriers, and raised supports. The renderer batches scenery and updates shadows when relevant geometry moves. Yard coordinates and vehicle handling are authored for this simulation. Live equipment and sensor integration require a separate data source and calibration.

## Development

Use Node.js 22.12 or later. CI uses Node.js 24.

```sh
npm ci
npm run dev
npm test
npm run build
```

Vite prints the local address. Use `npm run preview` to serve the production build from `dist/`. Tests drive all nine deliveries through the simulation controls and check fixed-step timing and telemetry exports.

The [GitHub Pages workflow](.github/workflows/pages.yml) installs dependencies, runs tests, builds the game, and publishes `dist/` with GitHub Actions. The build uses relative asset paths for project-site URLs.

## Forklift asset

The playable vehicle adapts the supplied Blender model by shivraj under CC BY 3.0. The source asset, license, and changes are listed in the [model attribution](public/assets/forklift-attribution.txt).
