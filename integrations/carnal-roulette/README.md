# Carnal Roulette integration

Carnal Roulette is a **screen-based first-person POV simulation**, not a VR
experience. Headsets, WebXR, XR controllers, spatial tracking and haptics are
out of product scope. Implementation caveat: the imported runtime still has a
legacy WebXR adapter (`navigator.xr.requestSession()`), scene handlers and VR
labels; these paths have not yet been disabled/removed and must not be exposed
as supported product behavior. The imported browser runtime is embedded from
`apps/web/public/carnal-roulette/` by the Nibhrito scene experience; it is not a
separate product or a replacement for the Nibhrito API.

## Architecture and current status

- Nibhrito owns characters, adult eligibility, sessions, messages, scene consent
  and persisted F-11 phase/intensity/transition history.
- The React scene host owns the launch flow and embeds the legacy browser runtime.
- The runtime provides local asset slots, scene presentation and local
  interaction/game state using a Three.js screen renderer.
- A narrow, versioned, exact-origin bridge currently synchronizes intensity.
- The runtime does not yet receive full character/session/narrative context or
  persist its action-wheel events, round state and local narrative events through
  Nibhrito APIs. The iframe is therefore only partially integrated, not a
  fully API-backed scene client.

## What is reused

- Original asset-pipeline UI, player/partner slots, scene choices, intensity,
  round duration, kink toggles and preview.
- Source JavaScript action catalogue, local game logic, narrative state machine,
  dialogue/audio systems and standard first-person screen interaction.
- Local image texture mapping, GLB model import, procedural adult mesh fallback
  and explicit body-part map inputs.
- Existing Nibhrito F-11 persisted adult eligibility, scene consent, intensity,
  phase controls and transition history. Only intensity is currently mirrored
  into the embedded runtime.

## Adaptation and limitations

The supplied snapshot was not bootable as-is: it referenced missing
`AssetPipeline` and `CharacterSystem` globals and an unavailable `VRButton`.
The integration adds compatibility support, partner 3/4 UI slots, file
validation/preview and a browser scene initialization path. It uses local GLB
models when supplied; image uploads are texture references on a procedural
mesh. The files do not contain a working image-to-3D identity reconstruction
model; importing TFJS and face-landmark scripts alone is not such a pipeline.

The original source included WebXR-oriented code, UI labels and manifests. Those
are outside the product scope, but some code and labels remain in the adapted
runtime: `legacy-runtime-adapter.js` still defines a `VRButton` with a
`navigator.xr.requestSession()` path, and `vr-scene.js` retains XR handlers.
This is technical cleanup still required, not a supported second mode. Remove
or hard-disable these paths and replace misleading labels before claiming the
current runtime cannot enter XR. Filenames and CSS IDs such as `vr-scene.js`
or `vr-overlay` are legacy implementation names only.

## Boundary and safety

The outer F-11 phase transitions and persisted history are authoritative in
Nibhrito. Intensity is synced to the embedded game; old action/round events are
still local to its iframe and are not currently written as F-11 transitions.
Character profiles are not auto-fetched into meshes: users select local images
or GLB files in the imported module's slots.

The runtime asks for an 18+ and adult-likeness consent attestation even when
opened directly. The Nibhrito launcher additionally requires the API-verified
adult cast and persisted scene consent. Kink toggles default off. Local canvas
recording is separate, requires a per-session checkbox, and never requests a
microphone. Legacy wildcard postMessage adapters are not loaded; only a
versioned, exact-origin intensity message is accepted. The source Taboo Roulette
module is not loaded into the runtime; its scripted family/forced scenarios are
not part of the integrated game. Asset URLs are restricted to local-origin,
blob and image data URLs to avoid silent remote media beacons.

The original snapshot's bundled `tests/automated-test-script.js` logs PASS
without asserting expected outcomes; it is retained as provenance, not counted
as a real test suite. Integration regression tests assert the launch gate,
retained controls, bridge restrictions and explicit recording consent.
