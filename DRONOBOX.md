# DronoBox App

A fork of the [Betaflight App](https://github.com/betaflight/betaflight-configurator) (2026.12.0) made by DroneTeam Twente for DronoBox build workshops. Participants get a guided, full-screen flow with a 3D model of the kit that takes itself apart to show the part each lesson is about. Instructors unlock the full Betaflight interface with a PIN.

Betaflight is GPL-3.0-or-later and so is this fork. The files listed below were changed or added by DroneTeam Twente, starting November 2026.

## What participants see

- **Overview** opens the exploded DronoBox V2 model. Pick a chapter on the model or in the list. **Assembly** resumes the most recent step in this tab. Choose **Setup** to connect an assembled kit or use the virtual drone.
- **Assembly** follows DroneTeam 8.0’s *The Drone Bible* (updated screw list) through 21 steps. Each moving step plays once after the camera settles on the part. Matching fasteners move together. Mint rings mark their seats. The camera follows cable pairs on each side and shows the first arm up close before pulling back for the other three. Pause, scrub or replay to inspect a movement. Use the arrows below the slider to jump between actions. Reduced motion keeps playback manual. The four-arm check and final inspection stay still. On step 21, pick Power, Signal or Motor to see just those wires through the frame. Pick Frame to put the lid back on. Drag to orbit and use the view buttons to look above or below the kit. The 27 original photos retain the manual’s figure numbers and page references, including the jump from Figure 26 to 29. They are included in the offline cache.
- **Review assembly** in Parts returns to the guide without clearing lesson progress. The guide stores only a step ID in session storage. It never writes to the controller or completes a hardware check.
- After connecting, eight lessons, mirroring the DronoBox V2 manual ("Drone Bible") and the 2026 workshop deck:
    1. **Parts**: a diagram of the eight parts drawn as the system they form (power from the battery through the power board and ESCs to the motors, signals from the receiver through the flight controller to the ESCs, the frame around it all) is also the checklist. Picking a part, in the diagram or on the model, colours it amber on the 3D model while the rest of the kit goes dark, flies the camera to it (to the nearest of the four motors, props or ESCs; the lid fades for the boards inside), lights the lines it sits on in the diagram, and shows a card in a fixed place under the diagram: what the part does, how it connects, and what to check on the participant's own build. **Looks right** ticks it and moves on to the next part. The checks are short on purpose: the assembly manual covers the detail.
    2. **Level**: a bubble level. Once the drone has been flat and still for two seconds, the accelerometer calibrates by itself. This comes first because lying still also lets the gyroscope finish zeroing itself after power-up; until it has, the model trails behind the real drone.
    3. **Direction**: the participant works out the board direction. A top view of the drone has a yellow arrow for where Betaflight thinks the board's arrow points, settable to 0°, 90°, 180° or 270° clockwise (a radio group, so arrow keys work); on the 3D board the same yellow arrow turns next to the real, white one. It starts at what the board has now. Tipping the nose down shows what each setting would do before anything is saved: the app turns the live reading the way Betaflight would with that setting, so the model tips right, back, left or forward, and each setting gets a tick or a cross. Only CW 270°, and only once it has been seen to tip the model forward, can be saved (one save, one reboot). The accelerometer's zero is stored in the board's own frame, so after the direction changes the app calibrates once more, automatically, while the drone lies flat.
    4. **Gyroscope**: the lid lifts, the flight controller rises out of the body and three axis rings follow the real drone. The lesson is about turn rate, not tilt: one tile per axis shows how fast the drone turns about it (°/s, from the attitude readings), a trace shows the last six seconds, and held still at an angle every line goes flat. Turning about all three axes unlocks Next; tapping a tile rocks the model about that axis. Then **Match the tilt**: a 3-2-1 countdown, six rounds that get harder (bigger tilts, both axes, a tighter match), a top-view dial with the drone's tilt as a dot and the pose as a ring, a hint for which way to go, and a best time for the session. The see-through drone on the model shows the same pose.
    5. **Motors**: the ESC lesson, one page built around the motor drawing: the six-step switching on wires A, B and C next to a top view of the motor. The magnet is drawn red N and blue S, and each coil with current shows the pole it makes on the side facing the magnet, so the magnet visibly turns its N towards the S coil. Slowed right down, with a line under it saying what the current step does. **One step** goes on by hand and the speed slider runs it; the 3D motor steps and its wires light in the same order. Three short points explain it, and **Swap two wires** crosses two wires and reverses the motor. Then a direction puzzle: all motors start clockwise and every prop on the map turns the way it is set; a tap flips one, arrows round the body and a meter show the twist on the frame, a count shows how many turn each way, and take-off shows the result with a hint for what to change.
    6. **Safety**: three ticks: props off (the 3D props come off), someone watching, battery plugged in (the 3D battery slides in). The battery goes into the power board, not the flight controller, so Betaflight cannot detect it and the participant ticks it.
    7. **Spin test**: unlock the motor test, then the app walks through M1 to M4. The participant drags a slider to spin the motor: the further, the faster, up to the kit's test throttle (`motorTestOffset`), and letting go springs it back and stops the motor. It works with mouse and touch only, because any key press switches Betaflight's motor test off. Once the motor has run for a moment the question appears: which way did it turn? A right answer moves on to the next motor; the direction is only revealed after answering. With the virtual drone, the motor on the 3D model turns its real way.
    8. **Ready**: pre-flight checklist.
- Every lesson shows its "How it works" explanation openly instead of folding it away.
- After the parts checklist, the 3D drone follows the real one on every step.
- The 3D view can be dragged in any direction and zoomed with the scroll wheel on every step.
- There is no radio lesson: the workshop does not connect a transmitter.
- English and Dutch.
- **Use a virtual drone** in Setup runs every lesson without a kit (see below).

Progress lives in `sessionStorage`, so it survives the reboot after saving, but the next group on the same laptop starts fresh once the browser is closed. If the connection drops mid-flow, the welcome page says which step to carry on from.

## The 3D model

The printed frame (body, arms, lid, latches, ESC mounts) and the flight stack (F4V3S, Matek power board, standoffs, screws) come from the team's `DronoBoxV2.step`, meshed by `tools/dronobox/build_kit_mesh.py` into `src/public/dronobox/dronobox-v2.bin` (1.2 MB, about 110k triangles; the four arms and ESC mounts are one mesh turned four ways). The STEP file itself is not in this repo. Rebuild with:

```bash
pip install gmsh numpy
python tools/dronobox/build_kit_mesh.py DronoBoxV2.step src/public/dronobox/dronobox-v2.bin
```

Motors, propellers, ESCs, receiver and battery are not in the STEP; they are modelled in `src/dronobox/stage/kitParts.ts` to their datasheet sizes (X2807 motor with spoked bell, MR 8045 props with their real pitch twist, LittleBee 20A in heat shrink, RP2 receiver, Turnigy 3S 2200 with strap, XT60 and balance lead).

### Assembly model

`src/dronobox/assembly.ts` maps each step to a chapter, parts list and figures. `assemblyMotion.ts` defines the action order and timing. The playhead, camera, parts and destination ring share that timeline, including when you scrub backwards. The English and Dutch copy lives in the DronoBox locale files. `AssemblyRig.ts` uses the CAD frame plus procedural hardware from `assemblyHardware.ts`. Screw lengths, thread profiles, pin positions and wire bends are illustrative. Use the photos for the wiring and verify the markings on the physical kit. Figure 12 and the body text disagree on the large connector name, so the guide follows the body text and identifies the largest yellow plug as XT60. Figure 23 demonstrates screw placement with the cable on the wrong side, as the manual notes.

## Interactive teaching and rendering

- **Parts:** an assembly slider lets the learner pull the kit apart and put it back together. Choosing a part opens the assembly again and moves the camera to it.
- **Gyroscope:** a tapped axis tile shows that axis on the model. Dragging the model or the arrow keys on the tile turn it further; picking up the real drone goes back to live readings. The demo never marks a hardware check complete or sends commands to the flight controller.
- Zoom buttons and reset-view work on touch screens. The model stays visible above the controls while scrolling lessons on narrow screens.
- Static scenes stop rendering after transitions settle, and attitude jitter under 0.2° does not wake them. Hidden/offscreen scenes stop immediately; input and visibility wake them. Rendering is capped at 60 fps and 1.6 million pixels. Reduced motion suppresses idle motion and inertial camera movement.
- CAD geometry is shared across reconnects. Scene-owned materials, textures and environment targets are released on unmount.
- The mesh converter orients each closed solid consistently before packing it, preserving separate CAD face vertices for sharp edges. `python -m unittest discover -s tools/dronobox -p test_mesh_winding.py` checks the winding repair.

## Instructor mode

**Instructor mode** link on the welcome page, or the graduation-cap button in the lesson header; PIN `2000` (set in `src/dronobox/kit.ts`). This shows every Betaflight tab, the search and the login, and adds **Instructor tools**:

- Reset this group's progress.
- Reset kit to the DronoBox baseline: runs a CLI batch and saves. **Empty until someone pastes a working kit's `diff all` into `baselineCli`.** Needs firmware 4.5.4 or newer.

The PIN keeps curious hands out of PID tuning. It is not security.

In a dev build (`npm run dev`) every step can be opened or skipped without the PIN.

## Virtual drone

**Use a virtual drone** in Setup connects Betaflight's built-in virtual flight controller. On its own that only fills in a static configuration, so `src/stores/dronoboxVirtual.ts` answers for the sensors the lessons read, like a fresh kit would:

- The attitude follows how the drone is held in the **Virtual drone** panel over the 3D view (`VirtualDroneDock.vue`): press towards a side to tip that side down, drag the outer ring to turn it, or use the arrow keys, Q/E and Space. Let go near flat and it settles on the table, perfectly still; tilted further, it stays "in your hand" with a slight shake.
- The flight controller sits turned 270° in the body and the alignment starts at Default, so tipping the nose down reads as a roll until CW 270° is saved. Saving goes through Betaflight's virtual reboot (disconnect and reconnect).
- The accelerometer reads about 3° off and is flagged as uncalibrated until it is calibrated; calibrating takes whatever the board reads at that moment as level.
- In the spin test the 3D motor turns its real way, since the model is the drone.

The virtual drone's settings and its lesson progress are kept in `sessionStorage` apart from a real kit's, so trying it never ticks off steps for a real drone.

## Defaults that differ from upstream

On a laptop's first run (`src/dronobox/init.ts`):

- Analytics opted out (upstream is opt-out, i.e. on).
- Auto-Connect on, so plugging in connects. A DronoBox save also turns it on for the session, so the app always comes back after the reboot.
- The first-run Options dialog is skipped.

## Files

New:

- `src/components/tabs/DronoBoxTab.vue`: the guided flow.
- `src/components/dronobox/`: `KitStageView` (3D canvas, part labels), `PartsMap` (the parts lesson's diagram), `AlignLesson` (the direction lesson), `GyroLesson`, `GyroTrace` and `TiltTarget` (the gyroscope lesson and tilt game), `EscLesson` and `MotorPhases` (the ESC lesson), `DirectionPuzzle`, `SpinTest` and `SpinThrottle` (the spin test), `MotorMap`, `InstructorDialog`, `DronoBoxWelcome`, `DronoBoxLogo`, `VirtualDroneDock`.
- `src/dronobox/stage/`: `KitStage` (scene, camera shots, exploded views, overlays, sandbox flight), `kitParts` (bought parts and overlays), `kitMesh` (loader for the CAD mesh).
- `src/composables/dronobox/useDronoBoxFc.ts`: all flight-controller traffic for the tab. It reuses upstream composables (`useMotorTesting`, `useMotorsData`, `useMspCliSession`, `useReboot`).
- `src/stores/dronobox.ts`: progress, parts checklist, pending re-level, motor answers, instructor lock.
- `src/stores/dronoboxVirtual.ts`: the virtual drone.
- `src/composables/dronobox/useGyroLesson.ts`: turn rates, the trace history and the tilt game.
- `src/dronobox/kit.ts`: kit facts (alignment, motor map, PIN, baseline, source URL).
- `src/dronobox/esc.ts`: six-step switching and coil layout for the ESC drawing.
- `src/dronobox/alignment.ts`: Betaflight's board rotations, used for the direction lesson's preview and by the virtual drone.
- `src/dronobox/sandbox.ts`, `init.ts`, `dronobox.css`.
- `locales/{en,nl}/dronobox.json`: strings in their own i18next namespace, so Crowdin updates to `messages.json` never conflict.
- `tools/dronobox/build_kit_mesh.py`, `src/public/dronobox/dronobox-v2.bin`.

Changed upstream files (kept small to make rebasing easy):

- `src/components/sidebar/sidebar_items.ts`, `useVisibleTabs.ts`, `Sidebar.vue`: `workshop` flag, lock filter, instructor menu, search and login hidden while locked.
- `src/components/tabs/LandingTab.vue`: welcome page while locked.
- `src/js/tab_switch.ts`: open the DronoBox tab after connecting while locked.
- `src/js/vue_tab_registry.ts`, `src/stores/navigation.ts`: register and allow the tab.
- `src/js/localization.ts`: `dronobox` namespace.
- `src/js/main.ts`: apply first-run defaults.
- `src/App.vue`, `src/index.html`: DroneTeam Twente branding and full-window mode while locked. The header uses the team’s vector logo in `src/images/droneteam-twente.svg`. Compact screens and the icons in `src/images/pwa` use its emblem.
- `vite.config.js`: Vercel commit fallback, cache the kit mesh for offline use.

## Not done yet

- Not tried on a real DronoBox. The live gyro lessons, the ghost game, the nose-down check in the direction lesson and the stillness check have only run against the virtual drone.
- The direction preview takes Default to mean CW 0° (the target's own gyro rotation is none). If the F4V3S target has a built-in rotation, the preview from Default is off by it; check on a real board that 270° is the setting that tips the model forward before saving.
- The attitude sign convention is copied from Betaflight's Setup tab; check on a real board that tilting the nose down tips the 3D nose down.
- On firmware with MSP API 1.47+ (2025.12 and later) alignment goes through the CLI (`gyro_1_sensor_align`). On older firmware it goes through MSP. Check which firmware the kits run.
- The re-level after setting the direction ran only against the virtual flight controller. On a real board, check that the second calibration finishes after the reboot and that angle mode holds level.
- The parts checks are generic; align their wording with the assembly manual once it is final.
- `baselineCli` is empty.
- The instructor tools retain Betaflight community links, attribution and sponsor tiles.
- Dutch strings need a read-through by a native speaker.

## Run

```bash
npm ci
npm run dev
```

Then open http://localhost:8080 in Chrome or Edge.

## Hosting (Vercel + Cloudflare DNS)

`vercel.json` builds the static site (`npm run build`, output `src/dist`, install with `--ignore-scripts` so husky does not look for a git hooks folder). `vite.config.js` falls back to `VERCEL_GIT_COMMIT_SHA` because Vercel builds have no `.git`.

1. The code lives in the public fork [ramzxy/dronobox-app](https://github.com/ramzxy/dronobox-app) on the default branch `dronobox`. Vercel deploys production from `master`; release commits are pushed to both branches. `sourceUrl` in `src/dronobox/kit.ts` points there.
2. Vercel project `dronobox-app`, framework preset "Other"; `vercel.json` sets the rest. Node 24.
3. Domains `box.droneteamtwente.nl` (main) and `dronobox.droneteamtwente.nl`, added in Vercel.
4. In Cloudflare DNS, a CNAME per subdomain to the target Vercel shows (`vercel domains verify box.droneteamtwente.nl`), proxy **off** (grey cloud), so Vercel can issue the certificate.

Web Serial only works on HTTPS, which Vercel provides.
