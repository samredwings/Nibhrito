# Carnal Roulette — first-person POV simulation

Carnal Roulette is a browser-based, screen-only first-person POV simulation. It runs on an ordinary desktop or mobile display using mouse, touch, keyboard and on-screen controls. **There is no VR mode, WebXR session, headset integration, XR controller or hand tracking.** The WebXR implementation, entry points and VR-specific UI have been removed from the shipped runtime.

The runtime is shipped under `apps/web/public/carnal-roulette/` and can be embedded by the Nibhrito web app. It contains a Three.js scene/game runtime and local interaction state. Nibhrito's React scene experience and API remain authoritative for persisted characters, sessions, messages, adult eligibility, consent, scene phase and intensity. The current iframe bridge is deliberately narrow (validated intensity synchronization); it is not yet a complete character, narrative, event or state RPC integration.

## Run locally

Serve the directory with a static server:

```bash
npx serve apps/web/public/carnal-roulette
# or
python3 -m http.server 8080 --directory apps/web/public/carnal-roulette
```

Open the served URL in a normal desktop or mobile browser. No headset or XR permission is requested.

## Layout

```text
carnal-roulette/
├── index.html              # Browser entry and first-person POV UI
├── module-manifest.json    # Screen-only module metadata
├── Plugin Manifest.json    # Screen-only plugin metadata
├── css/main.css
├── js/                     # Runtime scripts (load order in index.html)
├── docs/                   # Architecture and data-flow notes
└── tests/                  # POV runtime regression tests and source harness
```

## Runtime groups

| Group | Files | Role |
|---|---|---|
| Engine | `engine_core.js`, `engine_event-bus.js` | ECS and events |
| Game / assets | `game-logic.js`, `asset-loader.js`, `story-asset-pipeline.js` | Local rounds, uploads and context-to-scene setup |
| Audio | `audio.js`, `systems_audio-system.js` | Procedural audio |
| Input | `interaction.js`, `systems_interaction-controller.js` | Standard desktop/touch first-person input |
| Narrative | `systems_narrative-tone.js`, `systems_dialogue-engine.js`, `systems_action-catalog.js`, `narrative-state-machine.js` | Local tone, dialogue and action state |
| Scene / UI | `fluid-system.js`, `recorder.js`, `ui-controller.js`, `pov-scene.js` | Screen-rendered scene, local capture and HUD |
| Plugin | `plugin-interface.js`, `plugin-api.js`, `taboo-roulette.js` | Preserved integration scripts; not the active Nibhrito bridge |
| Boot | `app.js` | Runtime initialization |

## Nibhrito integration boundary

`apps/web/src/features/scene/CarnalRouletteStage.tsx` is the Nibhrito scene integration point. Nibhrito's F-11 API and React host own persisted scene lifecycle and consent. The embedded browser runtime currently receives a limited, validated intensity update; local action-wheel and round events, local character selections and other runtime state are not fully synchronized or persisted through Nibhrito APIs. Character profiles are not automatically loaded into the runtime's asset slots.

The intended direction is a screen-based POV presentation connected through a versioned parent/iframe adapter. Nibhrito remains authoritative; the browser runtime must never override server-side adult eligibility or consent. Full character/context delivery, event return, narrative integration and bidirectional state restoration remain future integration work.

## Removed VR implementation

The shipped runtime no longer includes a `VRButton`, `navigator.xr` access, `requestSession()`, renderer XR session handlers, XR controllers, tracked hands, VR entry/exit controls, or VR-labelled scene elements. The scene manager is `pov-scene.js`, the host scene object is `POVScene`, and the UI uses POV-specific identifiers. The imported upstream snapshot under `integrations/carnal-roulette/source/` is retained as provenance only; it is not shipped or loaded by this browser runtime.
