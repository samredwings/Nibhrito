# Source audit and adaptation decisions

## Imported snapshot

- Dropbox folder: `/carnal-roulette`
- Original source module identifier: `carnal-roulette-vr`, manifest version `3.0.0`
- Legacy plugin manifest: `2.0.0`, API `1.0`; newer source module manifest declares API `2.1`
- 35 files preserved under `source/`; 35 adapted runtime files copied to the Next public export plus two integration helpers (`legacy-runtime-adapter.js`, `kink-filter.js`).
- Original HTML uses Three.js r128 and TensorFlow.js 3.18.0 while the newer source manifest declares Three.js >=0.160 and TensorFlow.js >=4. The legacy runtime is kept on its own pinned CDN version rather than mixing the Nibhrito npm Three.js 0.160 package into a non-module global script environment.

The `source/` directory is an archival copy. Its VR/WebXR names, manifests, UI strings and permissions describe the imported upstream snapshot, not Nibhrito's product scope. Carnal Roulette in Nibhrito is intended to be a screen-based first-person POV simulation only; no headset, WebXR, XR controller, spatial-tracking or haptics support is intended. The shipped runtime has since removed the `VRButton` adapter, `navigator.xr` access, immersive session requests, renderer XR handlers, XR controller/hand tracking, and VR-labelled controls. The archival upstream source under `source/` is retained unchanged for provenance and is not loaded or served as the product runtime.

## Baseline integration

The production stage embeds the supplied `index.html` and its original configuration/game UI in an iframe. The prior synthetic Capsule/Sphere avatar stage was removed. The original image/GLB asset slots, body mapping, scene presets, partner count, round duration, intensity, kink selection, action catalogue, game logic, dialogue and audio systems are retained. The browser scene is presented on a normal screen in a first-person POV. WebXR implementation has been removed from the shipped runtime; only the separate archival upstream snapshot retains its original source code.

The upload was incomplete as a runnable application: `app.js` invoked missing `AssetPipeline` globals; `POVScene` initially depended on a missing `CharacterSystem`; the imported page also contained an unused `VRButton` call that has since been removed. The compatibility adapter implements local file preview/validation, GLB loading, procedural adult mesh fallback, face/torso/genital/hand texture map attachment, 1–4 partner slot configuration and screen-scene initialization. Partner 3 and 4 slots were missing from HTML despite the selector offering 1–4 and have been added.

**Honest generation scope:** the files import TensorFlow/face-landmark scripts but contain no inference path that reconstructs a complete identity/body mesh from a photograph. The adapter uses an uploaded GLB as the real model, or a procedural adult mesh with selected image maps. It does not label a photo as fully reconstructed into 3D.

## Nibhrito integration

- F-11's backend continues to enforce profile age >=18, explicit scene consent, phase/intensity bounds and transition history.
- The iframe launch additionally requires a one-time explicit likeness/media consent in the parent, and its own standalone 18+ / adult-consent gate.
- F-11 intensity is sent using a versioned, exact-origin, parent-source-checked `postMessage` contract. No PIN, profile or session identifier is passed to the embedded module. Legacy wildcard `plugin-interface.js` and `plugin-api.js` scripts are preserved in the snapshot but not loaded by production HTML.
- Nibhrito remains authoritative for persisted characters, sessions, messages, adult eligibility, consent and F-11 scene lifecycle. The current iframe bridge synchronizes intensity only; local action-wheel/round events, local character selection and narrative state are not yet fully synchronized or persisted through Nibhrito APIs.
- Kink options are individually opt-in and default unchecked; Anal pool is excluded unless Anal is enabled. Randomized kink acts require their matching opt-in(s); combined actions require every relevant option, group acts require multiple configured partners, and the unsupported “free use” action is filtered out. The legacy Taboo Roulette file is retained only as source and not loaded (its canned scenarios include family-role and forced-sex content).
- Recording captures canvas video only; it is separate, local-download based, gated by a per-session participant permission checkbox, and no microphone is requested.
- Image/model URLs are restricted to same-origin HTTP(S), local blob URLs and image-only base64 data URLs. User-selected files remain browser-local.

## Preserved source test limitation

`source/tests/automated-test-script.js` sends payloads and prints PASS without asserting the expected response. It is not used as integration test evidence.
