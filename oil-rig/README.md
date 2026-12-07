# Northstar offshore training

Northstar is a browser-based oil-rig safety simulator. The playable area is a marked route on the main deck of a fictional North Sea platform. The overview, scenario controls, route markers and debriefs are rendered inside the same WebGL canvas as the rig.

## Run locally

```sh
cd oil-rig
npm ci
npm run dev
```

Use `npm run build` for a static build in `dist/` and `npm test` for the navigation and drill checks.

Drag to orbit on the overview. On deck, the arrow keys move relative to the camera. WASD uses the inverted layout with A right, D left, W down and S up. Drag to look and press E to inspect a nearby station. You can also click or tap the deck, or select **Walk to objective** to follow the marked route. Tab reaches the same actions from the keyboard. Completion is tracked for the current session.

## Training scenarios

| Drill | Skills practiced |
| --- | --- |
| Deck induction | Check task-specific PPE and identify local alarms, routes and muster points. |
| Dropped objects | Recognize a lift-zone hazard, stop work from outside the exclusion zone and report it on the radio. |
| Permit to work | Hold a maintenance job when the permit and equipment tag differ or an isolation record lacks verification. |
| Emergency muster | Follow the drill announcement and marked route to Muster A, then check in and report anyone unaccounted for. |

Each drill includes two field checks, immediate feedback and a completion debrief. The scenarios are practice material for a fictional installation. Align them with site procedures and have an offshore training lead review them before using them in a formal program. [IADC RigPass](https://iadc.org/accreditation/rigpass/), [IADC Drilling Industry Training](https://iadc.org/accreditation/drilling-industry-training/), [IADC Dropped Objects](https://iadc.org/safety-meeting-topics/dropped-objects/).

## Assets and rendering

The runtime uses the supplied rig and Pete character. The rig export drops legacy water, smoke and ice helpers, clears cargo from the training lane and batches geometry by material. Near and far meshes switch by camera distance. Pete uses Mixamo idle and walk clips retargeted to his skeleton. The browser loads Pete when the first drill starts.

The water shader uses animated waves and Fresnel shading without an offscreen reflection pass. Mobile starts with a lower pixel ratio, fewer water vertices and an earlier LOD switch. The desktop rig and the mobile rig share the same deck collision and training content.

To regenerate the assets, use the scripts in `scripts/` with Blender, ImageMagick and meshoptimizer’s `gltfpack`. Export the rig LODs with `export_rig.py`, then compress each with `gltfpack -cc -vp 15`. Prepare Pete with `optimize_pete.py`, bake the supplied Mixamo FBXs with `retarget_pete.py`, then compress the export with `gltfpack -cc -kn -af 24`. Keep the original source files outside the web bundle.
