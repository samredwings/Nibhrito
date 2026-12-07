aders alone would not prevent the browser request from causing a side effect. | Added an exact-origin allowlist and request-level 403 rejection for untrusted `Origin` values. Defaults cover localhost development and Capacitor origins; separately hosted frontends can be listed with `NIBHRITO_CORS_ORIGINS`. Added regression tests for rejection and the Capacitor preflight path. |
| P0 | Automatic provider recovery could switch from an unavailable local default to an enabled, healthy cloud provider, contrary to the product blueprint's explicit cloud opt-in requirement. | Automatic fallback now considers only local adapters configured with loopback endpoints. A cloud adapter or non-loopback Ollama endpoint is used only when explicitly requested or deliberately configured as the enabled default. Provider metadata marks loopback local endpoints as on-device and non-loopback or cloud endpoints as off-device. |
| P1 | The persisted current user turn was placed in recent-history context and also sent as the provider's separate user message. | The context assembler keeps the current turn available for lore-depth positioning but omits it from the history block when it is separately sent as the user turn. |
| P2 | README product-document links used names that do not exist in the repository; README also claimed a SQLite mobile fallback although the current Prisma datasource is PostgreSQL. | Corrected links to the tracked lowercase filenames and described PostgreSQL as the current Prisma database requirement. |
| P2 | The previous closeout commit accidentally truncated the first 114 lines of this status file and left a partial word at the beginning. | Restored the historical status content from the preceding Batch 2.5 implementation commit and added the Batch 2.5/2.6 closeout records. |

### Batch 2.6 implementation

- Main behavior fixes and regression tests: [`8cdc2b26e1bd5101fff3dbe892c9e88d5b8f9828`](https://github.com/samredwings/Nibhrito/commit/8cdc2b26e1bd5101fff3dbe892c9e88d5b8f9828).
- Endpoint-aware privacy classification and loopback-only automatic fallback were finalized in [`16f9d177ec3df0053e2424debf2cbca2fc6efb55`](https://github.com/samredwings/Nibhrito/commit/16f9d177ec3df0053e2424debf2cbca2fc6efb55) and corrected after focused regression tests in [`233057d963d9d2b912a5ae3861629b0056b6234f`](https://github.com/samredwings/Nibhrito/commit/233057d963d9d2b912a5ae3861629b0056b6234f).
- Status recovery and verification: [`0ea31d4a8240ec699a1b373a9ee9d7872394fccd`](https://github.com/samredwings/Nibhrito/commit/0ea31d4a8240ec699a1b373a9ee9d7872394fccd).
- The README correction was reapplied to the final tree in [`ca7e038efcb0276c5a358fb096719dc88ad7312e`](https://github.com/samredwings/Nibhrito/commit/ca7e038efcb0276c5a358fb096719dc88ad7312e).
- All commits were published directly to `main`; no branch was created.

### Batch 2.6 final verification

Verified from a fresh clone of the final code tree at
`233057d963d9d2b912a5ae3861629b0056b6234f`, using a disposable PostgreSQL 16
database. The code and documentation changes are on `main`; this is the
reproducible sandbox verification evidence (not a claim that GitHub Actions
ran for these Git-data API ref updates).

| Command / check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed; lockfile up to date. |
| `pnpm typecheck` | Passed; 14 Turbo tasks. |
| `pnpm build` | Passed; 10 workspace build tasks, including Next.js static production build. |
| `pnpm test` | Passed; 79 tests across 18 test files: API 39, context engine 19, AI providers 13, contracts 5, embeddings 3. |
| `pnpm --filter @nibhrito/api lint` | Passed. |
| `pnpm --filter @nibhrito/web lint` | Passed with no warnings or errors. |
| API seed run twice | Passed; row counts remained `[2,2,1,1,2,1,3]` before and after the second run. |
| `git diff --check` and checkout status | Passed; clean checkout at the final code commit. |

The disposable database was isolated from production data. No Prisma schema,
migration, or dependency changes were required. The Android workflow was not
re-run for Batch 2.6 because no Android packaging source changed; the previous
Batch 2.5 Android run #29 remains the latest independently confirmed APK lane.

## Batch 2.7 — F-11 interactive intimate scene engine

F-11 was marked P2 in the Master Blueprint. It has been elevated as the current user-requested implementation priority. This batch implements the first integrated F-11 slice; it does not claim the entire adult roleplay product is complete.

Implemented in the current working tree:

- A deterministic phase ladder: intensity 1–3 uses INTRO → BUILD → AFTERCARE; 4–6 adds INTIMATE; 7–10 adds CLIMAX.
- A user-written scene situation, intensity control, and explicit consent confirmation before activation.
- Adult-only gate: every session participant must have a character profile age of 18 or older; unknown ages are rejected. The existing character schema already rejects newly-created ages below 18.
- Persisted scene activation, consent state, completion timestamp, and ordered transition audit records.
- API controls for start, intensity changes, next phase, immediate aftercare, completion, and transition-history retrieval. Conditional updates prevent concurrent advance clicks from recording the same phase twice.
- Conversation UI controls for situation, intensity, consent, progression, aftercare, and completion. Character creation now asks for an age so eligible adult profiles can use the mode.
- Active scene state and the user-written situation are passed into the context engine; the model is instructed to follow the persisted phase, respect boundaries, and only advance when the user advances it.

Verification in a fresh disposable PostgreSQL database:

- F-11 context-engine unit tests: 7 passed; scene context injection regression included.
- F-11 API integration tests: 6 passed; adult-age gate, consent gate, persisted situation, full intensity-8 progression, low-intensity progression, intensity changes, safe aftercare, completion, and transition audit covered.
- Full workspace test suite: 93 tests passed across 20 test files (API 45, context engine 27, AI providers 13, contracts 5, embeddings 3).
- `pnpm build`: passed across 10 workspaces.
- `pnpm typecheck`: passed across 14 Turbo tasks.
- API lint, web lint, and `git diff --check`: passed.
- Mobile-sized browser smoke test: passed through setup, consent, intensity 8, INTRO → BUILD → INTIMATE → CLIMAX, immediate aftercare, completion, and visible persisted transition history; no page/console errors.

Remaining F-11 work: richer boundary/preferences integration, model-evaluated phase progression from the narrative, scene templates, and additional safety/consent UX. The current engine is a deterministic control/state layer and does not itself generate explicit scene prose.

## Batch 2.8 — Verify API connection before saving (2026-12-06)

Closed the low-severity O-01 observation from the Batch 2.5 re-audit. The
server connection form now checks the configured server's `/health` endpoint
before writing the normalized API URL to local storage. The probe has a
six-second timeout, omits credentials and cached responses, and requires an
HTTP success response with `{ status: 'ok' }`. Unreachable, timed-out,
non-successful, and non-Nibhrito responses remain unsaved and are shown to the
user. The form disables its fields while the check is in progress.

No runtime dependencies, API changes, database migrations, or schema changes
were required.

### Verification

- `pnpm install --frozen-lockfile` — passed; lockfile unchanged.
- `pnpm --filter @nibhrito/web test -- src/lib/api-config.test.ts` — passed; 11 tests.
- `pnpm --filter @nibhrito/web test` — passed; 32 tests across 3 files.
- `pnpm typecheck` — passed.
- `pnpm lint` — passed.
- `pnpm build` — passed; all 10 workspace build tasks, including Next.js static export.
- `pnpm test` — passed against disposable PostgreSQL 16; 125 tests across API (45), context engine (27), AI providers (13), contracts (5), embeddings (3), and web (32).
- `git diff --check` — passed.


## Batch 2.9 — Three-person conversation start and scene cast handoff (2026-12-07)

The new-conversation flow now starts with two adult character profiles, making a
three-person cast with the player. Users can add or remove profiles (one to four
character profiles total); each profile requires a name and an integer age from
18 to 150. All profiles are created and attached to one session through the
existing multi-character session API. No schema or migration changes were needed.

The F-11 embedded Three.js runtime now receives the Nibhrito character count as
`partnerCount`. The player is implicit in the imported runtime, so two character
profiles produce `partnerCount=2` and a three-person scene. The launcher shows
the total party size and blocks casts outside the runtime's one-to-four partner
range rather than silently dropping participants. Existing adult eligibility,
scene-consent, and likeness-consent gates remain required.

### Verification

- Web tests: 45 passed across 4 files, including default two-profile creation,
  cast validation, multi-character record creation, session handoff, and runtime
  partner-count mapping.
- Full workspace tests: passed against disposable PostgreSQL 16; API 45,
  context engine 28, AI providers 13, contracts 5, embeddings 3, and web 45.
- `pnpm typecheck` — passed; 14 Turbo tasks.
- `pnpm lint` — passed; no warnings or errors.
- `pnpm build` — passed; 10 workspace build tasks.
- API seed run twice — passed; row counts remained `[2,2,1,1,2,1,3]`.
- `git diff --check` — passed.
- Mobile browser smoke test at 390px — cast editor rendered with two default
  profile cards and the expected three-person count; no application errors.

## Batch 2.10 — Complete private character studio (2026-12-07)

Expanded the separate Character Studio into a full character-card builder. The
user remains the implicit participant; no user-character profile is required.

The saved character definition now supports:

- Identity: name, title, age (18+), gender, pronouns, species, occupation and
  response language.
- Character card: short description, up to 12 tags, private visibility and
  optional portrait by image URL or direct JPEG/PNG/WebP upload. Uploaded art is
  resized in the browser and embedded in the existing private VisualProfile
  record, with no external image-hosting service required.
- Character depth: appearance, selected personality traits, backstory and key
  memories/facts.
- Roleplay setup: character role, relationship dynamic, initiative, pacing,
  narration perspective/style, voice habits, scenario, opening greeting and
  example dialogue.
- Adult roleplay preferences: content ceiling, consent approach, hard limits,
  soft boundaries and additional behavioral instructions.

Structured card fields are persisted as dedicated Character columns and are
included in the model's identity context. Portraits use the existing
VisualProfile relation. In character-first sessions, the first selected character's saved greeting
is inserted as the opening assistant message; `{{char}}` and `{{user}}` are
resolved to the character's name and “you”. Story-first and ensemble story
creation keep their own generated/imported opening prompt and do not prepend a
character greeting. The story builder preserves the selected cast order, and the
full saved card for every ensemble character is added to the model context.

Character publishing/marketplace visibility remains private-only because this
workspace is local-first and does not yet include a public character directory.

### Verification

- Web tests: 55 passed across 8 files, including the story prompt builder,
  character tag parsing, portrait-file validation and scene flows.
- API tests: 49 passed across 8 files, including character-card persistence,
  portrait URL/data-URL update, character-first greeting behavior, story-first
  greeting suppression and saved cast ordering.
- Context-engine tests: 30 passed; the full character card is included for the
  lead character and every additional ensemble member.
- Contracts: 7 passed, including tag limits, portrait URL/data-URL validation,
  and adult age enforcement.
- AI providers: 13 passed; embeddings: 3 passed.
- `pnpm typecheck` — passed; 14 Turbo tasks.
- `pnpm lint` — passed; no warnings or errors.
- `pnpm build` — passed; 10 workspace build tasks, including static export of
  `/characters/new` and the saved-cast story builder.
- Full `pnpm test` — passed; 16 Turbo tasks with all 55 web tests, 49 API tests,
  30 context-engine tests, 13 AI-provider tests, 7 contract tests and 3
  embeddings tests passing.
- Character-profile and participant-order migrations applied successfully to
  the disposable PostgreSQL 16 test database.
- `git diff --check` — passed.
- Desktop and 390px mobile browser screenshots — Character Studio and all
  sections rendered; no application errors (only the known missing favicon).
- Mobile browser portrait-upload smoke test — passed; a PNG was compressed to
  WebP, previewed in the form and produced no page errors.

## Batch 2.11 — Hybrid realistic scene preview (2026-12-07)

Added the first optional visual layer to the existing F-11 scene experience. The
existing conversation, roleplay context engine, saved character cards, memory,
lorebook, API-persisted scene phase/intensity, consent decisions and imported
Carnal Roulette runtime remain authoritative and unchanged.

The active scene stage now includes a lazy-loaded Three.js environment preview
with three selectable presets: modern bedroom, modern lounge and hotel suite.
The preview uses generated PBR surface textures, ACES tone mapping, warm/daylight/
cool lighting, a cinematic camera, pointer orbit and wheel zoom. Pixel ratio and
shadow use are capped/adaptive. If WebGL initialization fails, a readable 2D
fallback is shown and chat remains available. Renderer, texture, geometry,
material and observer resources are disposed on unmount.

Added a strict versioned Zod scene manifest. Environment, camera, lighting and
quality values are enumerated; asset/character references are identifiers rather
than URLs; positions are finite and bounded; props and character counts are
capped. The current renderer draws the environment and lighting presets only.
Prop and character model references are reserved contract fields, not yet a GLB
asset loader. No generated dataset HTML/JavaScript is executed or bundled.

Dataset evaluation and curation notes, architecture boundary, manifest contract,
security requirements, renderer lifecycle, limitations and next asset-pipeline
steps are documented in `docs/visual-scenes/README.md`.

### Verification

- New scene manifest and renderer integration tests: 10 passed.
- Full web suite: 74 passed across 12 files (including the concurrently merged character starter-data tests).
- Full API suite: 58 passed across 10 files (including the concurrently merged provider-controls coverage), using an isolated disposable
  PostgreSQL 16 database; all 7 migrations applied successfully.
- Context engine: 31 passed across 6 files.
- AI providers: 13 passed; contracts: 8 passed; embeddings: 3 passed.
- Full `pnpm test` — passed; 16 Turbo tasks.
- `pnpm typecheck` — passed; 14 Turbo tasks.
- `pnpm build` — passed; 10 workspace build tasks and static web export.
- `pnpm lint` — passed; API and web lint tasks.
- `git diff --check` — passed.
- Browser smoke test: desktop 1280px and mobile 390px; canvas rendered in both
  viewports with no application console errors. The existing missing favicon
  still returns 404 and is unrelated to this visual layer.

### Explicit follow-up work

- Persist selected environment and scene layout when the product requirements
  for user/session scene preferences are defined.
- Build a private, validated asset registry and approved GLB loading pipeline.
- Add realistic adult character models, rigging, facial expression and animation
  only after licensing, asset ownership and likeness-consent rules are defined.
- Add Android WebView/device-level GPU and thermal testing.
- Resolve manifest `props` and `characters` references through a local/private
  registry; do not introduce arbitrary remote asset URLs.
