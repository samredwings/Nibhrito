# Master Blueprint v2 — Progress review

**Reviewed:** 2026-12-08 · **Repository:** `main` at `c14abbe`

This is an implementation snapshot, not phase sign-off. A phase is complete only
when its blueprint exit gate has recorded passing evidence. Several slices have
landed out of phase; no phase exit gate is currently recorded as passed.

| Phase | Progress | Evidence and remaining gate work |
| --- | --- | --- |
| 0 · Rescue & freeze | Partial | Frozen install, typecheck, production build and production dependency audit pass. Still missing a rehearsed full-repository restore, complete feature inventory, history secret scan, migration-drift audit, test run and clean-checkout Android build. |
| 1 · Core loop | In progress | Character/session/chat, provider streaming, context assembly, memory/lorebook retrieval and incremental summary are implemented. The context audit is not persisted on assistant messages; the restart-survival and audit acceptance gate is not yet evidenced. |
| 2 · Modes & continuity | Partial | Story import/continuation, ensemble sessions, per-participant knowledge scope and local corpus retrieval exist. Server-side corpus ingestion/search jobs, block-level audit, the three-character leak test, relationship/learning queue, branching and full-app backup/restore remain incomplete. |
| 3 · Language & presence | Partial | Bengali guidance, local PDF/CSV corpus, scene lifecycle and visual scene preview exist; browser speech primitives are available. The scored Bengali rubric, integrated voice-note/call flows and complete POV/runtime bridge are not verified. |
| 4 · Advanced | Early groundwork | Scene rendering and media helpers exist. No production image-generation adapter, cancellable media worker or stable avatar-call flow meets its exit gate. |

The detailed task-by-task status and next actions are in
[`docs/STATUS.md`](../STATUS.md). Verification performed for this review:
frozen-lockfile install, workspace typecheck, production build,
`pnpm audit --prod` (no known vulnerabilities), and `git diff --check` passed.
Tests and the Android build were not run for this review.

**Deferred controls:** API PIN authentication and the age, consent and likeness
checks are parked per the owner's instruction. The API binds to loopback by
default; a LAN bind has no account/PIN authentication. See
[`docs/PARKING_LOT.md`](../PARKING_LOT.md).

**Blueprint integrity issue:** this Markdown file currently begins mid-sentence
in §06; §01–§05 and the beginning of §06 are absent. The HTML copy also begins
mid-section. The progress review below is grounded in the surviving task list,
current source and verification log; the missing requirement text has not been
reconstructed.

---

odel rotation — surfaced in health check |
| OpenRouter free models | Optional remote text, widest model choice | Free-list rotation, rate limits, routing/data notes per model shown before enabling |
| Image / TTS / STT adapters | Presence & visual features (P2+) | Free capacity is the bottleneck; every job is queued, cancellable, and failure-honest |

Selection & fallback policy

Fallback happens only if the owner enabled it, and the switch is announced in the reply badge. A private local conversation is never silently routed to a cloud provider. Failed generation returns a typed error with a retry — never a canned fake reply pretending to be the character.

Secrets

Keys live in the Android Keystore / OS keychain or a git-ignored `.env.local`; never in code, never in Git history. Phase 0 includes a secret-scan of the repo. The public repo contains zero real keys.

07 / bengali

## Bengali language & story corpus engine

Standard written Bengali (চলিত মান বাংলা) as a first-class output, with the owner's own story library steering style — by retrieval, with training as a separate experiment.

**Upload**txt / md / epub the owner controls

**Normalize**Unicode NFC, paragraph boundaries

**Chunk & taggenre, register, vocabulary markers**

**Retrieve**relevant excerpts into §05 slot 7

Register control

A per-character style guide states: standard written Bengali, no regional dialect slips, consistent pronoun forms, genre-appropriate vocabulary when enabled. The guide is a config file the owner edits — not hard-coded prompts scattered across routes.

Quality gate (F-19)

A fixed 10-scenario evaluation set with a simple rubric (register correctness, consistency, character voice, no dialect drift, correct Bengali orthography). Scored by the owner each time the model changes. Feature F-19 is DONE only when the rubric passes.

**What retrieval is not.**

Corpus retrieval changes prompts, not weights. It measurably steers style and vocabulary. Actual fine-tuning (LoRA) for voice or image identity needs capable hardware and is scheduled as an owner-run P3 experiment with go/no-go criteria — not as a free-tier promise.

08 / presence

## Voice, calls, and POV — staged realism

"Feels alive" is a latency, turn-taking, and continuity problem before it is a graphics problem. Each stage reuses the same engine and transcript.

Stage 1 · voice notes

### Push-to-talk in, speech out

STT → pipeline (§03) → TTS with captions and interrupt. Bengali STT/TTS quality is evaluated first with the §07 rubric; text fallback is always one tap away.

Stage 2 · voice call

### Continuous conversation

Call UI over the same session: barge-in, mute, end. Transcript persists as ordinary messages, so memory keeps growing during calls.

Stage 3 · POV scenes

### Full-screen first person

The screen becomes the scene: framing, ambient motion, choice buttons driven by SceneState and the intimate scene engine (F-11). Explicitly a screen mode — no headset or haptics claim.

**Video-style calls (F-24, P3):**

Character portrait with audio-reactive motion and blink/idle animation. Honest label in UI. True generated live video stays on the deferred list until hardware and free capacity make it real.

09 / android

## Android delivery

Keep the Capacitor shell for v2.0 — a rewrite buys nothing yet. Treat it as a real app, not a wrapped page.

Shell hardening checklist

- Back button = real navigation, not app exit
- Safe-area insets, keyboard resize, immersive POV mode
- App-private storage for DB, media, corpus; no public folders
- Lifecycle: process death restores the open session exactly
- Offline states and provider-down screens for every view
- Debug + release APK builds reproducible from a clean checkout

When native (Kotlin/Compose) is justified

- On-device GGUF inference needing NDK-level integration
- Sub-100ms audio paths for call realism
- Foreground services for long local jobs

Until then: Capacitor. Any native migration is its own phase with a data-migration doc — never a side task.

10 / cost

## Infrastructure & cost model

Zero recurring cost is an architectural requirement, not a hope. Pick the deployment shape early — it changes the design.

| Shape | Stack | Cost | Trade-off |
| --- | --- | --- | --- |
| A · Phone-first | API + SQLite-equivalent on device via Capacitor; local GGUF or remote text providers | 0 | Simplest to run daily; on-device model quality limited |
| B · Home PC host (recommended) | API + Postgres on the owner's PC; phone connects over LAN/tunnel; PC runs Ollama | 0 | Best quality/cost ratio; PC must be on for sessions |
| C · Free container | API on a free-tier host; DB on free-tier Postgres | 0 | Sleep/wake, quotas, key handling; acceptable as an experiment only |

**Recommendation:** build the engine provider- and host-agnostic (it already is, per §06), ship daily use on Shape B, keep Shape A as the offline fallback. Postgres stays for the PC host; the schema (§04) is portable enough that Shape A is a configuration, not a rewrite.

11 / roadmap

## Phased delivery with exit gates

Five phases. No phase starts until the previous gate passes. Every task is one vertical slice an AI agent can complete in a session — with an acceptance test attached.

Phase 0
Rescue & freeze

### Make the current repo safe and known

Backup, branch, inventory, build verification, secret scan, package-manager unification, schema-drift audit. Nothing is deleted; nothing new is built.

Gate: clean-checkout build matrix (web + Android) passes; inventory doc marks every earlier feature working / partial / stub / missing.

Phase 1
Core loop

### The one flow that makes it a product

Character CRUD → session → wired send-message pipeline (closing the storage/generation gap) → context engine with memory + lorebook injection → audit view → provider panel with one working adapter. All F-0 P0 features.

Gate: end-to-end test: create character, chat, restart app, reopen session — profile, history, and injected memories all present and audited.

Phase 2
Modes & continuity

### Three doors, growing characters

Story-first import + corpus retrieval, ensemble mode with per-character knowledge, relationship growth, character learning with review queue, session branching, export/import.

Gate: a story-led 3-character session runs 50 messages with correct knowledge scoping and measurable relationship progression.

Phase 3
Language & presence

### Bengali, voice, and POV

Bengali evaluation and register control, corpus style steering, voice notes, voice call mode, POV scene presentation with the intimate scene engine, first image adapter.

Gate: Bengali rubric passes; a voice session and a POV session both persist through the same pipeline as text.

Phase 4
Advanced

### Only what proves itself

Video-style calls (avatar), job worker for long media, consistency experiments (reference-conditioned images, optional LoRA), each with go/no-go criteria and no quota surprises.

Gate: every long job is cancellable and budgeted; no feature ships claiming more than it does.

### Task backlog (agent-ready)

T-01

**Backup, branch, freeze**Full repo backup, tag `pre-v2`, branch `v2-main`. **Accept:** restore-from-backup rehearsed and documented.

T-02

**Build matrix**Clean checkout → install → type-check → tests → web build → Android debug APK. **Accept:** all green on a fresh clone; failures logged as inventory items.

T-03

**Feature inventory verification**Trace every claimed feature: screen → API → DB → response. **Accept:** inventory doc with the four states per feature.

T-04

**Hygiene: package manager, secrets, drift**One package manager; secret scan of history; audit patch scripts and drifted migrations. **Accept:** no real keys anywhere; migration chain documented.

T-05

**contracts + domain packages**Extract Zod contracts and domain rules from routes. **Accept:** routes import from packages; no inline duplicate schemas.

T-06

**context-engine package**Deterministic §05 builder with budget config. **Accept:** unit tests for ordering, budget cap, and memory ranking.

T-07

**Provider gateway + first adapter**Gateway, typed errors, health check; local GGUF/Ollama adapter. **Accept:** streaming reply + typed failure surfaced in UI.

T-08

**Wire the send-message pipeline**Close the gap: message send → context → provider → persist → metadata. **Accept:** audit endpoint matches builder log for the same message.

T-09

**Memory + lorebook injection & audit**F-13/14/18 wired through the engine. **Accept:** deleting a memory changes the next reply's audit.

T-10

**Rolling summary**Background compaction of old turns. **Accept:** 200-message session prompt stays within budget.

T-11

**Phase-1 E2E suite**Restart-survival test, provider-failure test, ownership test. **Accept:** suite green in CI or scripted run.

T-12

**Corpus ingestion pipeline**Upload → normalize → chunk → tag as jobs. **Accept:** a 5k-word file ingests and is searchable.

T-13

**Corpus retrieval into context**Slot-7 injection with audit. **Accept:** style of replies measurably shifts with corpus on/off.

T-14

**Bengali style guide + evaluation set**Config-file register guide; 10-scenario rubric. **Accept:** owner-scored rubric recorded per model change.

T-15

**Story-first mode**F-06 end to end. **Accept:** imported story beats appear in audit; divergence on request works.

T-16

**Ensemble mode + knowledge scoping**F-07, F-09. **Accept:** private-fact leak test passes across 3 characters.

T-17

**Relationship growth + learning queue**F-16, F-17. **Accept:** scripted interaction raises level; rejected trait never resurfaces.

T-18

**Voice notes**F-22. **Accept:** spoken turn persists identically to typed; interrupt works.

T-19

**Voice call mode**F-23. **Accept:** 5-minute call → clean end, ordered transcript, no Android lifecycle loss.

T-20

**POV scene view + intimate scene engine**F-25, F-11. **Accept:** phase transitions logged; intensity setting changes the ladder; exit preserves timeline.

T-21

**Image adapter + consistency test set**F-26, start of F-27. **Accept:** fixed prompt set scored for same-character consistency.

T-22

**Video-style call (avatar)**F-24. **Accept:** 60s stable on target device; honest UI label.

T-23

**Job worker**F-34. **Accept:** cancel leaves no orphans; retry is idempotent.

T-24

**Export / import everything**F-30. **Accept:** round-trip restore verified on a fresh install.

12 / governance

## Governance: never lose this app again

Three codebases were built and lost features between them. The fix is process, not more code.

### Consolidation decision (from the repository comparison)

| Source | Decision |
| --- | --- |
| IMG-VDO (largest, 23-model schema, Docker, tests, Android) | **Base codebase.** Stabilized in place; schema evolved forward per §04. |
| intimate-rp-studio (context/ai injection, free-provider fallback, docs discipline) | **Port the context-injection approach and docs conventions** into the engine — they were the only working memory-injection in any build. |
| image-video-storybook (older 12-model version) | **Reference only.** Its dashboard API contract was consistent where the larger build regressed — use it to fix the dashboard response shape. |
| Live repo's separate message-storage and generation routes | **Close the wiring gap** via the §03 pipeline — the single most important fix in Phase 1. |
| Carnal Roulette (browser-based POV runtime embedded in Nibhrito) | **Keep as a screen-only first-person POV simulation.** Nibhrito owns persisted characters, sessions, messages, consent and F-11 scene state; the iframe currently synchronizes intensity only. Complete the character/context/event bridge as a later integration milestone. No headset VR, WebXR, controllers, spatial tracking or haptics. |

### Documents that own the truth

FEATURES.v2.md

§02 of this blueprint, verbatim, versioned. Scope changes are edits with a version bump — never silent. Superseded versions are kept in `docs/history/`.

STATUS.md

One line per feature: state (planned/partial/done), phase, last verified date, next task ID. Updated at the end of every agent session.

ADR/

Short decision records: provider choices, deployment shape, native migration triggers. One page each: context → decision → consequences.

### AI-agent session protocol

1. Open every session with: current task ID, its acceptance test, and the files allowed to change.
2. Agent must inspect before editing and present a short plan + file list first.
3. One vertical slice per session. Mixing tasks is refused.
4. No destructive DB commands without a same-day backup and explicit owner approval.
5. Session ends with: tests run + results, diff summary, STATUS.md and task checkbox updated, next task named.
6. A feature marked done without its acceptance test passing is a defect, logged as such.

13 / risks

## Risk register & testing strategy

Known failure modes — most of them already lived through in this project's history.

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Free-tier model list/quotas change or vanish | High | Provider-agnostic gateway (§06); local path always functional; capability display, no lock-in |
| Hugging Face Spaces sleep / queue at call time | High | Health check before session; typed Asleep error; explicit fallback opt-in |
| Phone RAM too small for good local models | Medium | Shape B (PC host) as primary; model-size guidance in UI |
| Bengali STT/TTS quality below bar | Medium | Rubric gate before shipping F-22/23; text fallback always present |
| Identity drift in generated portraits | High | Consistency test set (T-21); P3 label; no UI promise beyond what scores show |
| Schema drift / hand-patched migrations (history!) | Medium | §04 rule: forward migrations only, backup first, drift audit in T-04 |
| Agent marks features done unverified (history!) | High | Acceptance-test traceability (§02) + session protocol (§12) |
| Another silent feature loss between rebuilds | High | FEATURES.v2.md as single source; STATUS.md states; consolidation decision frozen (§12) |
| Secrets leak into the public repo | Medium | T-04 secret scan; Keystore/env-only storage; public repo stays clean |

### Test strategy

Automated

- **Unit:** context builder (ordering, budget, ranking), memory decay, scene state machine transitions
- **Integration:** every API group against a throwaway DB; ownership and validation paths
- **E2E:** Phase-1 restart-survival script; provider-failure simulation; branch/export round-trip
- **Build:** clean-checkout matrix green before any merge

Human (the owner)

- Bengali rubric per model change (T-14)
- Presence feel: call latency, interrupt responsiveness
- Monthly walkthrough: random 3 sessions reopened, memory audited

14 / appendix

## Deferred list, sources, glossary

Explicit honesty about what is NOT promised, so nothing silently fails later.

Explicitly deferred / best-effort

- Real-time synthetic video of the character (avatar stands in, F-24)
- Guaranteed face identity across all generated media (measured, not promised, F-27)
- Fine-tuned weights for voice/image on free tiers (owner-run experiment only)
- Headset VR / haptics (POV is a screen mode by design)
- Any claim of "infinite memory" (budgeted, curated, audited — by design)

Glossary

- **Session engine** — the single §03 pipeline all modes share
- **Register** — চলিত মান বাংলা, standard written Bengali
- **Corpus** — the owner's uploaded story library used for retrieval
- **Knowledge scope** — which facts each character may reveal
- **Gate** — the exit test a phase must pass before the next begins

This blueprint consolidates: the owner's full requirements (three start modes, cast scenes, memory and growth, standard Bengali with a story corpus, voice and call presence, POV scenes, visual consistency, multi-provider free AI, Android-first, zero cost); the three earlier codebase comparisons (IMG-VDO as base, intimate-rp-studio's injection approach, image-video-storybook's dashboard contract); and the previously identified wiring gap in the live repository's conversation routes. It is the planning document — execution happens in the repository through the §12 protocol.
