# Nibhrito Vision Engine — Proposed ncnn Integration Plan

**Status:** Proposed; deferred to a later implementation stage  
**Prepared:** 8 December 2026  
**Latest code commit reviewed for this plan update:** `d225a5ed551d6f9f217ed36ba04b4ca5d57e19f3`  
**Implementation status:** Not started. This document does not authorize dependencies, model downloads, API changes or database migrations.

## Executive recommendation

Introduce an optional, local-first Nibhrito Vision Engine for image preprocessing. Use Tencent ncnn behind a narrow adapter boundary, with a browser/WebAssembly proof of concept first. The first user-facing capability should be portrait/background segmentation for a selected character image. Face detection may follow as a separate, opt-in crop-assistance feature.

The first milestone should accept a JPEG, PNG or WebP image; run segmentation locally in a Web Worker with locally packaged runtime/model files; return a mask and previewable transparent-background derivative; preserve the original; and require the user to approve the derivative before saving it. No image bytes should be sent to the Nibhrito API or a third-party service during inference.

This lane extends existing character/media work. It must not become a second media store, a second scene engine, or a replacement for chat, memory, provider or context-engine architecture.

## Current project fit

The current repository already contains relevant pieces:

| Existing area | Current state | Implication |
|---|---|---|
| Frontend/mobile | Next.js 15, React 18, TypeScript, Capacitor 6.2.3; static export is part of Android packaging | Runtime must be client-only and compatible with static export and Capacitor WebView. |
| Character visuals | VisualProfile stores referenceUrl, portraitUrl and notes; character portrait upload flow exists | Reuse the existing character profile and upload UX. |
| Media package | @nibhrito/media has VisualReferenceSheet, appearance-prompt helper and MIME/size validation | Reuse concepts, but split browser-safe utilities from Node-only code. Its current entry imports node:path and must not be bundled blindly into a browser worker. |
| Media API | POST /api/media registers metadata and a URL | The inspected endpoint is not a binary upload implementation. Do not assume it stores image bytes. |
| Scene layer | CarnalRouletteStage uses RealisticScenePreview; scene manifest uses stable identifiers, not arbitrary URLs | Keep preprocessing separate from Three.js. GLB/scene usage comes later through an approved asset registry. |
| Blueprint status | T-21 image adapter/consistency is partial; portrait upload and media helpers exist, but generation adapter and scored consistency set remain incomplete | This proposal covers preprocessing only; it does not close T-21. |
| Security/consent | Current code requires NIBHRITO_REQUIRE_LOCAL_PIN=true and an already configured profile PIN before a non-loopback bind. LAN startup rejects the development auth bypass. localAuth protects API routes; five bad attempts per client address in a 60-second window trigger a 60-second in-process lockout. docs/PLUGINS.md records this policy. PARKING_LOT.md is stale and still says PIN auth is parked/unmounted. Scene age/consent/likeness controls remain listed as parked. | Treat current code and tests as authoritative; reconcile the stale parking-lot documentation in Phase 0. Keep inference local and do not add image uploads to a LAN API until access-control and consent/likeness requirements are re-verified. |

The supplied audits at cc047b1 and 8d8ca08 are historical snapshots. The current main branch has advanced beyond them. Re-read the live STATUS, PARKING_LOT, media routes, media package and current scene runtime before implementation. The 8 December master-blueprint review records no phase exit gate as passed; it records frozen install, typecheck, production build, production dependency audit and diff check as passed in that review, while tests and a clean-checkout Android APK build were not rerun in that specific review. Re-run the complete current gate before new runtime work.

### Security documentation drift found during this review

The latest code commit reviewed for this plan update is `d225a5e` (`fix(security): disable dev auth bypass on LAN`). Current `apps/api/src/app.ts` mounts `localAuth` on `/api` when `NIBHRITO_REQUIRE_LOCAL_PIN=true`. `apps/api/src/index.ts` verifies that flag and an existing `LocalProfile` before allowing a non-loopback bind, and refuses exposed binding if the development authentication bypass is enabled. `apps/api/src/lib/network-security.ts` owns the startup policy; tests cover loopback, missing PIN enforcement, missing profile enrollment, allowed LAN configuration and rejection of the development bypass on an exposed listener. `apps/api/src/middleware/auth.ts` requires `X-Local-PIN` on protected routes. A development bypass is permitted only on loopback, never on LAN. The middleware applies `PinAttemptLimiter`: five incorrect attempts from one client address inside a 60-second window trigger a 60-second in-process lockout; successful verification clears that address's failed-attempt state. This limiter is single-process, not distributed rate limiting. `docs/PLUGINS.md` documents the current deployment and PIN behavior. The current `docs/PARKING_LOT.md` remains stale: it still says PIN auth is parked/unmounted and LAN requests have no PIN authentication. Reconcile it during Phase 0. That same parking-lot document still states that scene age eligibility, consent and likeness confirmation gates are disabled; those requirements need an explicit product decision before any portrait is shared, generated, or bound to a scene.

## ncnn candidates

The awesome-ncnn repository is a catalogue, not a drop-in Nibhrito SDK.

| Candidate | Recommended disposition |
|---|---|
| nihui/ncnn-webassembly-portrait-segmentation | First proof of concept. Its sample is camera/video-oriented and must be adapted for file input. The README pins an older 2023 ncnn WebAssembly package and Emscripten 3.1.28; rebuild or validate against a pinned current toolchain. |
| nihui/ncnn-webassembly-scrfd | Second, separate capability for face bounding boxes/crop assistance. Detection is not identity recognition. Verify model outputs, landmark availability, license and quality first. |
| nihui/realsr-ncnn-vulkan | Later evaluation. The inspected implementation is a native Vulkan command-line tool, not browser-ready WebAssembly. |
| nihui/waifu2x-ncnn-vulkan | Later evaluation for illustrated assets; also a native Vulkan application in the inspected repository. |
| EdVince/ClothingTransfer-NCNN | Research lane only. Its documented pipeline combines CT-Net, OpenPose, human parsing and DensePose; its README describes a bundle over 1 GB and about one minute of processing. |

Use the official Tencent ncnn repository for runtime/build/model-conversion guidance. Do not add the entire catalogue or every demo dependency to the web bundle. Package only a selected, tested runtime and model.

**Licensing gate:** ncnn identifies BSD 3-Clause licensing and the inspected RealSR project contains an MIT license. That does not grant rights to every demo or model weight. Record exact source commit, model provenance, code and weight licenses, attribution and redistribution rights before packaging any model. An unverified or missing license is not permission to redistribute.

## First-release scope

**In scope**
- Local portrait segmentation in browser/WebView.
- JPEG, PNG and WebP input, aligned initially with the current 25 MB media validation ceiling (confirm a practical inference cap).
- EXIF orientation normalization and bounded image resizing.
- Web Worker execution, cancellation, cleanup and progress/error states.
- Foreground mask and locally composed preview.
- Before/after preview, retry, cancel and explicit approval.
- WASM feature detection with a basic/non-threaded fallback.
- Web and physical Android WebView compatibility testing.

**Out of scope**
- Text-to-image or image-to-image generation, prompt editing or appearance-consistency generation.
- Face recognition, identity matching, biometric identification or automated attribution.
- Automatic 3D human/GLB generation, rigging, facial animation or scene-texture assignment.
- Virtual try-on, video segmentation/interpolation, voice or TTS.
- Server-side inference, remote image uploads, new queue or new database schema in the POC.
- Changes to chat streaming, memory, lorebook, corpus, provider routing or scene lifecycle.

## Proposed architecture

Character Studio / image picker  
→ existing file validation and image normalization  
→ client-only Vision UI controller  
→ Web Worker with engine-neutral VisionEngine interface  
→ ncnn WebAssembly adapter and local versioned model manifest  
→ segmentation mask and derived preview  
→ user review / approve / cancel  
→ existing portrait/media path, only after the storage contract is confirmed.

Boundaries:
- UI owns file selection, preview, progress, cancellation and approval; it does not know ncnn tensor layouts.
- Engine interface owns task/capability contracts, cancellation and lifecycle; it does not call Prisma, Express, chat providers or scene-state APIs.
- WASM adapter owns module/model loading, tensor conversion, inference and memory release.
- Model manifest records model ID/version, source, upstream commit, SHA-256, input/output contract, size, license and supported WASM variants.
- The caller decides whether an approved result is saved. Inference returns an in-memory result and never silently uploads or overwrites the original.

Suggested code ownership, subject to kickoff review:
- apps/web/src/features/vision/ for UI and client controller.
- apps/web/src/workers/vision.worker.ts for worker protocol.
- apps/web/public/vision/ for pinned, versioned WASM/model assets.
- packages/contracts only for genuinely shared browser-safe contracts.
- packages/media for existing helpers after Node-only utilities are separated from browser-safe logic.

Do not create a new package solely for naming. Decide whether the interface belongs in a new vision package or the web feature after checking the Turbo build graph and package conventions.

The upstream demos expose basic, SIMD, threads and SIMD+threads variants. Select only supported variants and keep a basic fallback. WebAssembly threads generally require cross-origin isolation and SharedArrayBuffer support in browsers. Verify current hosting and Capacitor WebView behavior before enabling threads; do not add COOP/COEP headers as a guess.

## Media and storage decisions

VisualProfile has referenceUrl and portraitUrl. MediaAsset and a media API route exist, but the inspected POST registers metadata and a URL rather than accepting a binary image body. The @nibhrito/media helper validates media and builds appearance-prompt anchors; it is not an inference runtime or complete durable file-storage service.

For the POC, keep input/output in memory or temporary browser-local objects while previewing. Never store a blob URL as a durable database reference; it is session-scoped. Do not store large base64 data URLs in PostgreSQL as a substitute for file storage. Do not POST image bytes to /api/media until binary storage and API access controls are reviewed.

Before durable saving, decide binary location, stable asset ID, backup/restore behavior, deletion/replacement/orphan cleanup, owner scope, LAN access controls and consent/likeness representation. The PIN behavior must be based on the current environment flag and tested middleware/startup guard, not the stale parking-lot text. Scene age/consent/likeness controls are still recorded as parked; do not assume they are active. A processed 2D portrait is not an approved 3D model or face texture. Later scene use must resolve stable asset IDs through a private registry, never arbitrary remote URLs.

## Phases and exit gates

| Phase | Work | Exit gate |
|---|---|---|
| 0 — Re-baseline | Confirm current main SHA; reconcile old audits; run frozen install, typecheck, lint, build, full tests, dependency audit and clean-checkout Android APK build. Verify NIBHRITO_REQUIRE_LOCAL_PIN, configured-profile LAN enrollment, rejection of the development auth bypass on LAN, loopback-only dev bypass, X-Local-PIN middleware and attempt-limiter tests; review docs/PLUGINS.md; reconcile stale PIN statements in docs/PARKING_LOT.md; review the current portrait/media path and parked scene consent/likeness requirements. | Existing release gates are green or remaining failures are explicitly resolved/accepted. No ncnn dependency yet. |
| 1 — Feasibility | Build a disposable prototype; verify model provenance/license; rebuild/validate ncnn + Emscripten; test WASM variants; measure model size, latency and memory | Model card, license record, compatibility matrix, measurements and explicit go/no-go decision. |
| 2 — Engine foundation | Define browser-safe contracts, worker protocol, adapter, manifest, version pinning, cancellation and cleanup | Worker tests pass; UI remains responsive; failure/fallback works; no image upload occurs. |
| 3 — Segmentation POC | Add optional file-to-mask workflow in Character Studio; preserve original until approval | Web and Android WebView smoke tests and all acceptance checks pass. |
| 4 — Face detection | Evaluate SCRFD as a separate opt-in crop-assistance task | Quality/latency measured; no identity matching; independent release gate. |
| 5 — Durable asset integration | Define storage/ID/backup contract, route protection and consent/likeness rules; connect approved output to VisualProfile/MediaAsset | Restart/backup/restore/delete tests pass; no transient blob URL persisted; access controls reviewed. |
| 6 — Native/advanced media | Only if WASM misses agreed device targets, evaluate native Capacitor ncnn plugin; assess RealSR, waifu2x and clothing transfer separately | Benchmarks show material gain; fallback is maintained; every model has independent license/release review. |

No calendar estimates are assigned. Phase exits depend on evidence, not merely code or a merged commit.

## Acceptance criteria for segmentation

**Functional**
- Supported image can be selected from the existing character image flow.
- Invalid, malformed, unsupported or over-limit inputs fail safely.
- EXIF orientation and dimensions are normalized.
- Mask and preview are generated; original remains unchanged.
- User can preview, cancel, retry and approve.
- Failure leaves ordinary portrait upload available.

**Performance/platform**
- Inference runs in a worker; UI remains interactive.
- Runtime selects supported WASM variant and falls back to basic.
- Current desktop browsers and a representative physical Android WebView are tested.
- Offline operation is checked after packaged model assets are available.
- Record cold model-load time, warm p50/p95 inference, peak memory, output dimensions and WASM/model size. Set product thresholds after Phase 1 measurements; do not invent them.

**Privacy/storage**
- Network inspection confirms no input image bytes are sent to external services or the Nibhrito API during local inference.
- Temporary URLs and worker buffers are released on cancel/navigation/completion.
- No original is overwritten.
- No durable save occurs before storage and access-control approval.

**Engineering**
- Tests cover file validation, orientation, corrupt model, variant selection, mask dimensions, worker errors, cancellation and cleanup.
- UI tests cover preview, approval, cancel, retry and fallback.
- Frozen install, typecheck, lint, build, full tests and Android build pass.
- STATUS.md records model version, license, device matrix, benchmarks, commit and evidence. T-21 is not marked complete solely because segmentation works.

## Principal risks

| Risk | Mitigation |
|---|---|
| Old 2023 WebAssembly sample/toolchain | Treat it as a reference; rebuild using pinned supported tools and test fixtures. |
| Threaded WASM unavailable | Keep basic fallback; enable threads only after hosting/WebView isolation support is proven. |
| Main-thread freeze, memory/thermal pressure | Worker execution, bounded dimensions, cancellation, buffer release and low-end Android benchmarks. |
| Large model/offline cold start | Package only the selected model; measure APK/static payload and test offline after install. |
| Model/code redistribution not permitted | Model-card and provenance/license approval before packaging weights. |
| Media API mistaken for file storage | Verify binary behavior and define storage before persistence. |
| Stale security documentation or misconfigured LAN deployment | Verify the PIN + enrolled-profile guard, LAN dev-bypass rejection, loopback-only dev bypass, header middleware and limiter. Reconcile PARKING_LOT.md with code and PLUGINS.md; keep inference local. |
| Likeness/consent requirements assumed active | Confirm the current state of parked scene age/consent/likeness controls and define explicit requirements before shared, generated or scene-bound portrait use. |
| 2D portrait confused with 3D character | Keep the pipelines separate and resolve future scene assets by stable ID. |
| Scope expands | Keep segmentation bounded; every additional model gets independent evidence and approval. |

## Decisions to complete at kickoff

| Decision | Current proposal | Final answer |
|---|---|---|
| First platform | Web + Capacitor Android WebView | TBD |
| First model | Portrait segmentation WASM, subject to review | TBD |
| Input cap | Existing 25 MB ceiling; confirm practical limit | TBD |
| Minimum device | Name representative physical Android device | TBD |
| WASM threading | Basic fallback mandatory | TBD |
| Model packaging | Local, versioned and checksummed assets | TBD |
| Persistence | None in first POC | TBD |
| API upload | Not allowed in first POC | TBD |
| Face detection | Separate opt-in follow-up | TBD |
| Performance thresholds | Set after Phase 1 benchmark | TBD |
| License reviewer | Assign owner | TBD |

## Sources

Nibhrito:
- STATUS.md — https://github.com/samredwings/Nibhrito/blob/main/docs/STATUS.md
- PARKING_LOT.md — https://github.com/samredwings/Nibhrito/blob/main/docs/PARKING_LOT.md
- Visual scene architecture — https://github.com/samredwings/Nibhrito/blob/main/docs/visual-scenes/README.md
- Media helpers — https://github.com/samredwings/Nibhrito/blob/main/packages/media/src/index.ts
- Media API route — https://github.com/samredwings/Nibhrito/blob/main/apps/api/src/routes/media.ts
- Prisma schema — https://github.com/samredwings/Nibhrito/blob/main/apps/api/prisma/schema.prisma
- Current API bind guard — https://github.com/samredwings/Nibhrito/blob/main/apps/api/src/index.ts
- LAN enrollment policy — https://github.com/samredwings/Nibhrito/blob/main/apps/api/src/lib/network-security.ts
- PIN middleware / attempt limiter — https://github.com/samredwings/Nibhrito/blob/main/apps/api/src/middleware/auth.ts
- Current security deployment guidance — https://github.com/samredwings/Nibhrito/blob/main/docs/PLUGINS.md
- PIN hashing and limiter — https://github.com/samredwings/Nibhrito/blob/main/apps/api/src/lib/pin.ts
- PIN setup / web gate — https://github.com/samredwings/Nibhrito/commit/a95b66cfd4caf6dd1074177daf7a60ccf4eec857
- LAN enrollment and throttling — https://github.com/samredwings/Nibhrito/commit/4cc3dc36cc53bd97e8b470efb17db6c19da35776
- LAN development-bypass hardening — https://github.com/samredwings/Nibhrito/commit/d225a5ed551d6f9f217ed36ba04b4ca5d57e19f3

ncnn:
- awesome-ncnn — https://github.com/zchrissirhcz/awesome-ncnn
- Tencent ncnn — https://github.com/Tencent/ncnn
- Portrait segmentation WASM — https://github.com/nihui/ncnn-webassembly-portrait-segmentation
- SCRFD WASM — https://github.com/nihui/ncnn-webassembly-scrfd
- RealSR — https://github.com/nihui/realsr-ncnn-vulkan
- waifu2x — https://github.com/nihui/waifu2x-ncnn-vulkan
- ClothingTransfer-NCNN — https://github.com/EdVince/ClothingTransfer-NCNN

Audit snapshots supplied:
- Batch 2.2 implementation brief — explicit deferrals for image generation, appearance consistency, voice/video and storage/job contracts.
- Comprehensive audit at cc047b1 — earlier blocker/security/functional snapshot; recheck against current code.
- Full re-audit at 8d8ca08 — six remaining defects at that SHA; reconcile rather than carrying the list forward.
- Carnal Roulette runtime audit — re-audit the current runtime before integrating into the iframe/scene path.

**End state:** a bounded proposal for a later stage. No ncnn code, model, dependency, API route, migration or user-facing feature is included in this plan.
