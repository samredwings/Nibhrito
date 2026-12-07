# Nibhrito visual scene layer

Status: **first renderer slice implemented; asset and character-model integration remains planned**.

This document describes the hybrid visual architecture introduced in Batch 2.11. It is intentionally separate from the roleplay engine: the scene renderer is a presentation layer, not a second narrative or consent system. POV means a first-person presentation on a normal screen; this product does not include headset VR, WebXR, XR controllers, spatial tracking or haptics.

## Product direction

Nibhrito keeps the conversation, character cards, memories, lorebook, scene controls and consent decisions in its existing 2D experience. A Three.js viewport is an optional visual companion. Users can continue chatting if WebGL is unavailable or if they prefer the 2D interface.

The visual target is cinematic realism: physically based materials, believable room scale, restrained warm/cool practical lighting, soft shadows, natural camera framing and detailed licensed assets as they become available. The first renderer slice creates procedural room environments with Three.js primitives and PBR materials. It is a realistic-styled environment foundation, not a claim of photorealistic humans or production-ready character models.

## Existing engine boundary

`apps/web/src/features/scene/CarnalRouletteStage.tsx` remains the integration point. It now renders `RealisticScenePreview` while retaining the existing F-11 progress, intensity, phase transitions, aftercare and completion actions.

The following remain authoritative and are not changed by the visual layer:

- API-persisted scene phase, intensity, consent confirmation and transition history.
- Adult-cast eligibility and the explicit Nibhrito scene-consent gate.
- The separate likeness-consent check before the imported legacy runtime opens.
- Chat streaming, context assembly, character identity, memory and lorebook retrieval.

The new preview does not send events to the API, generate narrative text, advance phases, change intensity, or write character/session memory. The imported Carnal Roulette runtime remains a separately consent-gated, screen-based POV iframe and is not replaced by the preview. The shipped runtime has removed its WebXR implementation and VR-labelled controls; the untouched upstream source archive is retained separately for provenance only.

## Runtime design

| Concern | Implementation |
|---|---|
| Renderer | Existing `three` dependency, version `0.160.0` |
| Loading | `import('three')` inside a client-side effect; no SSR WebGL initialization |
| Scene selection | `modern-bedroom`, `modern-lounge`, `hotel-suite` |
| Lighting | `warm-evening`, `soft-daylight`, `cool-night` |
| Camera | Cinematic default, pointer drag to orbit, wheel to zoom |
| Materials | `MeshStandardMaterial` / `MeshPhysicalMaterial`, ACES filmic tone mapping, sRGB output |
| Performance | Pixel-ratio cap; adaptive shadow map budget; no continuous animation loop |
| Cleanup | Resize observer, pointer/wheel listeners, geometries, materials and renderer disposed on unmount |
| Fallback | CSS scene placeholder and readable status if WebGL initialization fails |
| Mobile | Responsive viewport, touch pointer support, conservative auto-quality and existing 2D chat retained |

The scene is rendered once, then again only after resize or user camera input. The default `auto` quality mode limits shadows to larger displays with at least six reported logical CPU cores. `balanced` disables shadows; `high` explicitly enables them. These are heuristics, not a hardware benchmark.

## Scene manifest contract

`apps/web/src/features/scene/scene-manifest.ts` owns the versioned Zod contract. Call `parseSceneManifest(unknown)` at any future untrusted boundary; do not cast external data directly to `SceneManifest`.

Version 1 includes:

- `id`: stable identifier, never a URL or path.
- `environment`: one of the three supported environment presets.
- `camera`, `lighting` and `quality`: constrained enums.
- `props`: up to 64 references to known prop identifiers with finite, bounded coordinates.
- `characters`: up to four stable character references with finite, bounded coordinates; `modelId` is an identifier only, never a URL.

The current preview renders the environment and lighting presets. `props` and `characters` are forward-compatible contract slots; they are not yet resolved to GLB assets or rendered as human models. Do not present them as implemented asset loading. A future asset registry must resolve IDs to approved local/private asset records and must never accept arbitrary remote URLs from a manifest.

## Hugging Face dataset evaluation and curation

Source: [ccore/ThreeJS-3D-Scenes-v2](https://huggingface.co/datasets/ccore/ThreeJS-3D-Scenes-v2).

The dataset is a collection of prompt/Three.js scene examples and preview material, not a pretrained model or a ready-made realistic avatar library. It is used as an engineering reference for scene composition, room structure, camera behavior and procedural object patterns. Representative records inspected during evaluation included:

- `scene-expansion-0161` — hard/padded wall panel comparison, a schematic/voxel interior example.
- `scene-expansion-0162` — reading alcove room-acoustics scene, a low-poly environment example.
- `scene-expansion-3681` — multigenerational character cast, a low-poly character-scene example.

These examples demonstrate useful scene-building patterns but also confirm why the dataset alone cannot satisfy the realistic human-model requirement. The first renderer does not execute or bundle the dataset's assistant-generated HTML/JavaScript. Patterns are reimplemented in the controlled Nibhrito renderer. Any future copied geometry, code, preview or asset must be reviewed for license provenance and third-party rights before distribution; the dataset's stated MIT terms do not automatically clear embedded third-party materials.

## Asset pipeline still required

The next visual milestone should add a controlled asset registry and support for approved GLB models:

1. Define a private asset record with stable ID, owner/scope, MIME type, byte size, checksum and licensing/consent metadata.
2. Validate GLB structure, file size, texture dimensions and triangle budgets before use.
3. Resolve model IDs through the registry, not user-supplied URLs.
4. Load GLB files using a Three.js loader version matched to the installed Three.js core.
5. Dispose textures, materials, geometries and object URLs when a scene changes or unmounts.
6. Preserve portrait/character identity in 2D when no approved 3D model exists.

Do not use a character portrait as implied permission to create or publish a likeness. Keep likeness consent separate from generic environment rendering and from recording consent.

## Development and verification

From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm --filter @nibhrito/web test -- src/features/scene/scene-manifest.test.ts src/features/scene/realistic-scene-preview.test.ts src/features/scene/legacy-launch.test.ts
pnpm --filter @nibhrito/web lint
pnpm --filter @nibhrito/web typecheck
pnpm --filter @nibhrito/web build
pnpm typecheck
pnpm test
pnpm build
pnpm lint
```

The Android static-export workflow builds the web package with its workspace dependencies (`pnpm --filter @nibhrito/web... build`) so generated contract package declarations exist on a clean runner. A direct web-only build from a pristine install does not build those workspace dependencies first.

The manifest and renderer lifecycle tests are in `apps/web/src/features/scene/`. Existing `legacy-launch.test.ts` checks continue to protect cast mapping, consent gates and the imported runtime bridge. Batch 2.11 verification: full workspace suite passed after the main-branch merge (74 web, 58 API, 31 context-engine, 13 AI-provider, 8 contract and 3 embeddings tests); typecheck, build, lint and desktop/mobile renderer smoke tests passed. The API tests used an isolated disposable PostgreSQL 16 instance.

## Known limitations

- The initial scene selector is component-local; selected environment is not persisted to the API or user preferences.
- No realistic 3D human avatars, facial animation, skeletal animation or motion capture are included in this slice.
- Prop and character manifest entries are validated but not resolved/rendered yet.
- There is no upload endpoint, asset database, GLB sanitizer or private asset store in this milestone.
- The procedural environment uses generated geometry and materials; detailed surface textures and photorealistic assets remain future work.
- WebGL behavior and performance still need device-level Android verification.
