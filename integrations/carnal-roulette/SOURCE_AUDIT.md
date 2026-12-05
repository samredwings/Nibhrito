# Source audit and adaptation decisions

## Imported snapshot

- Dropbox folder: /carnal-roulette
- Source module: carnal-roulette-vr, manifest version 3.0.0
- Legacy manifest: version 2.0.0, API 1.0
- Current manifest: API 2.1, Three.js >=0.160.0, TensorFlow.js >=4.0.0
- Original HTML loads Three.js r128 and TensorFlow.js 3.18.0; this does not
  satisfy the current manifest. The manifests and page were not silently
  rewritten; all originals are preserved under source/.

## Reused and adapted

- Three.js scene composition, lighting, staging and WebXR as the visual
  direction for a responsive, abstract 3D stage.
- The module's scene/narrative framing and status HUD concepts.
- A React-native integration rather than a standalone HTML iframe. Phase,
  intensity and history remain controlled by Nibhrito's F-11 API and database.
- Production renderer uses the workspace dependency three@0.160.0; the
  frontend includes matching @types/three declarations.

## Not activated from the original runtime

The legacy runtime has no reliable production consent boundary at the
interaction entrypoint. In addition, the bridge accepts wildcard or
unvalidated message origins, character/profile defaults can invent adult age
and consent, and the asset pipeline includes identity/face/body mapping and
genital geometry. Recording and microphone permissions are also advertised
without a separate recording-consent flow.

For those reasons, the original image-to-body/face reconstruction, explicit
body-part/contact interactions, sexual action catalog and dialogue templates,
non-consensual narrative presets, arbitrary postMessage permission bridge,
and session recording are not loaded by Nibhrito. The production stage uses
abstract, fully clothed, non-identifiable adult silhouettes; it does not
accept reference photos, render nudity or simulate sexual contact.

## Test harness limitation

source/tests/automated-test-script.js sends payloads and then prints PASS
without asserting the plugin rejected them. It is retained as supplied for
reference only and is not run or counted as a passing security test.

## Production safety boundary

- The API remains the source of truth for adult-cast eligibility, consent
  confirmation, phase transitions, intensity and transition history.
- The stage does not advance a phase automatically.
- Aftercare is terminal in the stage presentation; the user must explicitly
  finish the scene.
- WebXR is optional and is shown only when the browser reports immersive VR
  support in a secure context.
- No camera, microphone, file upload or recording APIs are requested.
