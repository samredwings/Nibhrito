# Carnal Roulette integration

The complete Dropbox snapshot remains preserved, byte-for-byte, under `source/`
(35 files). The production web export ships the 35-file adapted copy plus two
compatibility/consent helpers under `apps/web/public/carnal-roulette/` and embeds that original game interface from
F-11's scene panel. It is not replaced with a generic Three.js avatar scene.

## What is reused

- Original asset-pipeline UI, player/partner slots, scene choices, intensity,
  round duration, kink toggles, preview and VR launch.
- The source JavaScript action catalogue, game logic, narrative state machine,
  dialogue/audio systems, interaction and WebXR scene renderer.
- Local image texture mapping, GLB model import, procedural adult mesh fallback,
  and explicit body-part map inputs.
- Existing Nibhrito F-11 persisted adult eligibility, scene consent, intensity,
  phase controls and transition history. A narrow versioned exact-origin bridge
  synchronizes intensity into the embedded runtime.

## What needed implementation (the supplied snapshot was not bootable as-is)

The source HTML calls `AssetPipeline.init()` and `CharacterSystem` globals that
were absent from the 35-file upload. It also uses `VRButton` without loading its
script. The integration adds a compatibility adapter, partner 3/4 UI slots,
file validation/preview and a real scene-generation/VR button path. It uses
local GLB models when supplied; image uploads are texture references on a
procedural mesh. The supplied files do **not** contain a working image-to-3D
identity reconstruction model; importing TFJS and face-landmark scripts alone
is not such a pipeline.

## Boundary and limitations

The outer F-11 phase transitions and persisted history are authoritative in
Nibhrito. Intensity is synced to the embedded game; the old action/round events
are still local to its iframe and are not currently written as F-11 transitions.
Character profiles are not auto-fetched into meshes: users select local images
or GLB files in the imported module's slots.

The runtime asks for an 18+ and adult-likeness consent attestation even when
opened directly. The Nibhrito launcher additionally requires the API-verified
adult cast and persisted scene consent. Kink toggles default off. Local canvas
recording is separate, requires a per-session checkbox, and never requests a
microphone. Legacy wildcard postMessage adapters are not loaded; only a
versioned, exact-origin intensity message is accepted. The source Taboo Roulette
module is not loaded into the runtime; its scripted family/forced scenarios are
not part of the integrated game. Asset URLs are restricted
to local-origin, blob and image data URLs to avoid silent remote media beacons.

The original snapshot's bundled `tests/automated-test-script.js` logs PASS
without asserting expected outcomes; it is retained as provenance, not counted
as a real test suite. Integration regression tests assert the launch gate,
retained controls, bridge restrictions and explicit recording consent.
