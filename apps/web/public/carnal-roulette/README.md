# Carnal Roulette — first-person POV simulation

Carnal Roulette is a browser-based, screen-only first-person POV simulation. VR is out of product scope: the intended experience is a first-person viewpoint on an ordinary display, controlled with standard browser input. Important implementation caveat: the imported runtime still contains a legacy `VRButton` adapter and `navigator.xr.requestSession()` path, plus VR labels/handlers. Those paths are not part of the intended POV experience and must be disabled or removed before the runtime can truthfully be described as technically incapable of entering XR.

The runtime is shipped under `apps/web/public/carnal-roulette/` and can be embedded by the Nibhrito web app. It contains a legacy Three.js scene/game runtime and its own local interaction state. Nibhrito's React scene experience and API remain the authority for persisted characters, sessions, messages, adult eligibility, consent, scene phase and intensity. The current iframe bridge is deliberately narrow (validated intensity synchronization); it is not yet a complete character, narrative, event or state RPC integration. Do not describe the iframe as fully API-backed.

## Run locally

Serve the directory with a static server:

```bash
npx serve apps/web/public/carnal-roulette
# or
python3 -m http.server 8080 --directory apps/web/public/carnal-roulette
```

Open the served URL in a normal desktop or mobile browser. Mouse, touch, keyboard and on-screen controls are the intended interaction model. Do not enable the legacy XR adapter; removing/disabling it is a remaining implementation cleanup.

## Layout

```text
carnal-roulette/
├── index.html              # Browser entry and first-person POV UI
├── module-manifest.json    # Current descriptive module metadata/host contract
├── Plugin Manifest.json    # Preserved legacy source manifest; VR permissions are historical
├── css/main.css
├── js/                     # Runtime scripts (load order in index.html)
├── docs/                   # Architecture and data-flow notes
└── tests/                  # Legacy browser harness; see integration tests for assertions
```

## Runtime groups

| Group | Files | Role |
|---|---|---|
| Engine | `engine_core.js`, `engine_event-bus.js` | ECS and events |
| Game / assets | `game-logic.js`, `asset-loader.js`, `story-asset-pipeline.js` | Local rounds, uploads and context-to-scene setup |
| Audio | `audio.js`, `systems_audio-system.js` | Procedural audio |
| Input | `interaction.js`, `systems_interaction-controller.js` | Standard desktop/touch first-person input; no XR controllers |
| Narrative | `systems_narrative-tone.js`, `systems_dialogue-engine.js`, `systems_action-catalog.js`, `narrative-state-machine.js` | Local tone, dialogue and action state |
| Scene / UI | `fluid-system.js`, `recorder.js`, `ui-controller.js`, `vr-scene.js` | Visual scene, local capture and HUD; `vr-scene.js` is a legacy filename, not a VR capability |
| Plugin | `plugin-interface.js`, `plugin-api.js`, `taboo-roulette.js` | Preserved legacy integration scripts; not the active Nibhrito bridge |
| Boot | `app.js` | Runtime initialization |

## Nibhrito integration boundary

`apps/web/src/features/scene/CarnalRouletteStage.tsx` is the Nibhrito scene integration point. Nibhrito's F-11 API and React host own persisted scene lifecycle and consent. The imported browser runtime currently receives a limited, validated intensity update; local action-wheel and round events, local character selections and other runtime state are not fully synchronized or persisted through Nibhrito APIs. Character profiles are not automatically loaded into the runtime's asset slots.

The intended direction is a screen-based POV presentation connected through a versioned parent/iframe adapter. Nibhrito remains authoritative; the browser runtime must never override server-side adult eligibility or consent. Full character/context delivery, event return, narrative integration and bidirectional state restoration remain future integration work.

## Historical source note

The imported snapshot used VR/WebXR terminology and contains legacy identifiers such as `vr-scene.js`, `vr-overlay`, and a legacy plugin manifest. Those names and the remaining XR adapter code are legacy source artifacts, not supported product behavior or a requirement. The XR code has not yet been removed/disabled, so the implementation cleanup remains outstanding. See `integrations/carnal-roulette/SOURCE_AUDIT.md` for the import/adaptation record.
