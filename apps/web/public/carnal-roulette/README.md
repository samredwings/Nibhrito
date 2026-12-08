# Carnal Roulette — screen-based POV runtime

Carnal Roulette is a browser-based, screen-only first-person POV simulation for ordinary desktop and mobile displays. It uses mouse, touch, keyboard and on-screen controls. **It does not implement VR, WebXR, headset integration, tracked controllers or hand tracking.**

The Nibhrito React host and API remain authoritative for saved characters, sessions, messages and F-11 scene lifecycle. The iframe uses a sandbox without `allow-same-origin`; host and runtime authenticate messages by the exact `Window` reference rather than trusting an origin string.

## Run locally

Serve the directory with a static server:

```bash
npx serve apps/web/public/carnal-roulette
# or
python3 -m http.server 8080 --directory apps/web/public/carnal-roulette
```

Open the served URL in a normal browser. No headset or XR permission is requested.

## Runtime layout

```text
carnal-roulette/
├── index.html
├── module-manifest.json
├── Plugin Manifest.json
├── css/main.css
├── vendor/
│   ├── three.min.js
│   ├── GLTFLoader.js
│   └── THREEJS-LICENSE.txt
├── js/                 # Classic scripts loaded in index.html order
└── docs/
    ├── architecture.txt
    ├── data-flow.txt
    └── directory-structure.txt
```

Runtime regression tests live in `apps/web/src/features/scene/`, outside the shipped public asset directory. The upstream source archive is retained separately for provenance and is not loaded by this runtime.

## Nibhrito integration

`apps/web/src/features/scene/CarnalRouletteStage.tsx` is the host integration point. When the iframe is ready, Nibhrito sends a v2.1 initialization message containing the selected character profiles, scene phase, intensity, situation and environment. The runtime maps those profiles to its local partner slots and uses available portrait URLs as local texture references. The host also sends validated intensity updates while the scene is open.

The runtime can return a limited persisted event: when an action changes the mood of a mapped Nibhrito character, it sends a `character-mood-change` RPC event. The host validates the iframe window and event type, then writes the event through the active F-11 scene API. Events are rejected when the scene is not active.

### Bridge protocol

- Runtime → host: `carnal-roulette-ready@2.1`.
- Host → runtime: `carnal-roulette-init@2.1` with cast and scene context.
- Host → runtime: `scene-intensity@1` updates.
- Runtime → host: `carnal-roulette-rpc@2.1` narrative events.
- Host → runtime: `carnal-roulette-rpc-response@2.1`.

The runtime client is `js/plugin-interface.js`. It accepts RPC responses only when `event.source === window.parent`; the host similarly checks the iframe `Window` and the sandbox's opaque `null` origin. The bridge does not add `allow-same-origin` to the iframe sandbox.

## Deliberate integration limits

The API-backed host remains authoritative. The embedded runtime still keeps its action history, round clock, round state, interaction state and locally uploaded image/GLB assets in the browser. It does not send a full action transcript, round-state snapshots, local asset files, or dialogue output back to Nibhrito. Character mood-change events are the only runtime game-state events currently persisted by this bridge. This is not a full bidirectional session-state synchronization layer.

User-selected assets are local to the browser tab; this runtime does not upload them to a remote generation service. Recording remains off unless the user separately checks the recording-consent control and explicitly starts recording.

## Security and presentation

- Three.js and the matching classic GLTF loader are vendored locally with the license file.
- Script dependencies loaded by `index.html` are local; the runtime does not require a remote script CDN.
- The iframe sandbox does not grant same-origin access or XR presentation/tracking permissions.
- Kink/action pools fail closed unless the corresponding options are explicitly enabled.
- The shipped scene is screen-only. WebXR APIs, immersive session requests, XR controllers and VR UI are not part of this runtime.
