# Nibhrito Build Status

## Batch 2.2 automated checks

| Command | What it proves |
|---|---|
| `pnpm typecheck` | Types across every workspace package. |
| `pnpm build` | Package, API, and Next.js production builds. |
| `pnpm test` | Workspace unit suites plus the database-backed chat loop. |
| `DATABASE_URL="postgresql://nibhrito:nibhrito@localhost:5432/nibhrito_test?schema=public" pnpm --filter @nibhrito/api test` | The create-character → create-session-with-cast → send-message → read-message loop, including invalid character, missing participant, and wrong PIN paths against disposable PostgreSQL. |
| `pnpm --filter @nibhrito/api db:seed` (run twice) | Creates the sample characters, lore, memories, cast-attached session, scene state, and provider defaults without duplicating records. The seed command generates Prisma Client before executing. |

## Known gaps / explicit deferrals (Batch 2.2)

- Response streaming is implemented with SSE and delivered over `fetch`; `EventSource` was rejected because it cannot send the PIN header.
- At Batch 2.2, corpus retrieval was still an empty list. Subsequent work added client-side retrieval of approved local snippets, but server-side ingestion and indexing remain deferred. `@nibhrito/domain`, `@nibhrito/media` and `@nibhrito/speech` still have incomplete application integrations.
- Provider selection resolves at runtime, but per-provider model choice is still environment-driven rather than stored per profile.
- PIN auth uses scrypt with in-process throttling. It is adequate for a single local user and is not a hardened multi-user authentication system.
- Voice/video generation, production image-generation adapters, appearance consistency, a queue worker, and full fresh-install backup/restore acceptance remain unimplemented or unverified. Backup, job and media API route modules were subsequently mounted; their presence does not mean a background job worker or full backup recovery flow is complete.

## Batch 2.2 CI evidence

- [T-09 full workspace gate: typecheck, build, and tests passed](https://github.com/samredwings/Nibhrito/actions/runs/46287678479).
- [T-10 disposable-PostgreSQL seed command ran twice successfully](https://github.com/samredwings/Nibhrito/actions/runs/46287678479).
- The workflow also runs the explicit API integration command against the disposable `nibhrito_test` database.
- Seed idempotency is checked by comparing character, memory, lore, session, participant, scene-state, and provider row counts before and after the second seed run.

## Re-audit verification (2026-11-30)

The re-audit report was checked against the current `main` tree at
`2c168c66` and the follow-up verification commits. The following items were
already implemented in that tree; an end-to-end regression test now protects
the session-scoped streaming path:

- Route chain: `app.ts` mounts `routes/index.ts` under `/api`;
  `routes/index.ts` mounts `sessions.ts` under `/sessions`; and
  `sessions.ts` mounts the merge-params messages router at
  `/:sessionId/messages`. The public API path is
  `/api/sessions/:sessionId/messages`.
- Streaming: `messages.ts` calls `openSse(res)` for
  `Accept: text/event-stream` and emits named `token`, `done`, and
  `error` events. JSON remains available to non-streaming callers.
- Cancellation: the route owns an `AbortController`, aborts generation on an
  incomplete request or disconnected response, and passes its signal to the
  provider.
- Continuity: successful assistant persistence triggers `refreshSummary`;
  memory retrieval uses `memoryRetriever` with a scoped-query fallback;
  response metadata includes injected memory and lore IDs.
- Provider errors: `packages/ai-providers/src/errors.ts` contains
  `SECRET_PATTERNS`, `redact()`, and `mapHttpStatusToError()`.
- Contract names: the Zod schema exports inferred payload names, while the
  canonical `SessionCreateInput` and `SessionUpdateInput` interfaces are in
  `packages/contracts/src/types/session.ts`. Duplicate barrel exports were
  avoided rather than introducing shadowing type aliases.

The following database-backed CI run passed, including the new
session-scoped SSE end-to-end test, typecheck, build, full tests, seed
idempotency, and the explicit API integration command:

- [Re-audit verification on `e7b8945`: all verification steps passed](https://github.com/samredwings/Nibhrito/actions/runs/46462317582).

## Batch 2.2 commit evidence

Output of `git log --oneline -11` on `main`:

```text
e7b8945 fix: avoid duplicate session contract exports
fccddb5 refactor: give session input types distinct names
779eafa test: verify session-scoped SSE chat end to end
2c168c6 docs: include Batch 2.2 commit evidence
d824b01 docs: link complete Batch 2.2 CI evidence
8072313 docs: record seed idempotency assertion
3074430 ci: assert seed reruns do not add database rows
de09921 docs: record Batch 2.2 verification and deferrals
0859afa ci: run the explicit database-backed API gate
2fd0337 fix: preserve API dependency version
420f9e6 fix: generate Prisma client before database seeding
```

## Batch 2.3 re-audit verification (2026-12-01)

The live repository was cloned and verified on the existing `main` branch at
`99410441aa918f429ba5ec0587f3cb9056b71506` (the same HEAD recorded by the
Batch 2.3 work order). GitHub reported one branch (`main`) and no open pull
requests. The clone was clean before verification. No application code was
changed during this audit.

The following checks passed locally against that exact source tree:

| Command / check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed; lockfile unchanged. |
| `pnpm typecheck` | Passed; 14 Turbo tasks. |
| `pnpm build` | Passed; all 10 workspace package builds, including the Next.js production build. |
| `pnpm lint` | Passed; API and web lint tasks, no warnings or errors. |
| `pnpm test` | Passed; 15 Turbo tasks. API: 7 files / 28 tests; contracts: 1 / 4; context engine: 5 / 18; embeddings: 1 / 3; AI providers: 4 / 13. |
| `pnpm --filter @nibhrito/api test` | Passed separately; 7 files / 28 tests, including session-scoped JSON/SSE chat and PIN-auth coverage. |
| API seed run twice | Passed; character, memory, lore, session, participant, scene-state and provider row counts remained `[2,2,1,1,2,1,3]`. |
| `git diff --check` | Passed. |

The database-backed checks used a disposable PostgreSQL 16 database and the
repository's existing migrations. The production build added `dist/types` to
`apps/web/tsconfig.json`; that generated-only edit was discarded and is not
part of this status update.

### Corpus retrieval prerequisite (not implemented)

The context engine already accepts `CorpusChunk[]` and has a `CORPUS` prompt
slot, and the shared contracts define `CorpusDocument`, `CorpusChunk` and
`CorpusSearchResult`. However, the current checkout has no corpus Prisma model
or migration, no persisted corpus repository, no ingestion path, and no corpus
search/index implementation. `packages/bengali-corpus/src/index.ts` remains an
empty placeholder, while the message route still supplies `corpusChunks: []`.
The embeddings package currently provides memory retrieval primitives, not a
persisted corpus index. Therefore there is no existing source or search method
to wire into the context assembler safely.

Corpus retrieval remains **deferred / not integrated**. The smallest design
prerequisite for approval is to establish (1) the corpus owner/scope contract
(for example, the owner-controlled library and how documents are made available
to a character or session), (2) persisted `CorpusDocument` and ordered
`CorpusChunk` records containing normalized text and language/tag metadata,
and (3) a deterministic bounded search strategy. PostgreSQL full-text search
is a dependency-free first option; semantic retrieval would additionally need
an explicit persisted embedding/index strategy. Once those choices and a real
corpus source exist, a separate narrowly scoped task can wire retrieval into
the existing `CORPUS` slot and test scope isolation, ordering, duplicate IDs,
empty results and limits. No schema, endpoint, upload UI, dependency or
retrieval behavior was added in Batch 2.3.


## Batch 2.4 Android build lane (2026-12-01)

### Implementation

The Android SDK setup failure was reproduced in Android run #19. The action's
default package list included the retired SDK package `tools`; its log ended
with `Warning: Failed to find package 'tools'` and
`sdkmanager` exit code 1. The workflow now explicitly passes
`packages: platform-tools`. [Android run #21](https://github.com/samredwings/Nibhrito/actions/runs/46633131125)
confirms that `android-actions/setup-android@v3` completes successfully and the
dependency install step also passes.

Next.js now uses `output: 'export'` with the existing `distDir: 'dist'`,
`images.unoptimized: true` and `trailingSlash: true`. The routing choice is
a single static query-string route, not a separate export-only build:
`/sessions/view/index.html?id=<session-id>` opens an existing conversation,
and `/sessions/view/index.html?id=new` opens the create-conversation form.
The page reads the query string after hydration because Capacitor's local asset
server serves nested static pages by their explicit `index.html` path; links
that omit it remain on the home page on Android. This retains the existing
chat component and API contracts while keeping the route statically exportable.

The Capacitor packages are aligned to `6.2.3`:
`@capacitor/core`, `@capacitor/android` and the new
`@capacitor/cli` devDependency. Package scripts and the workflow use the
workspace-local `pnpm exec cap` binary. The empty
`apps/web/android/.gitkeep` marker is removed, `cap add android` no longer
has `continue-on-error`, and CI verifies the required export files before
calling Capacitor.

### Android API address configuration

The Android build accepts `NEXT_PUBLIC_API_URL` from the repository-level
GitHub Actions variable at build time. When supplied, it must be an HTTP(S)
URL ending in `/api` and must not be a loopback address. When it is absent,
the native app does not fall back to localhost: it prompts the user to enter
a reachable API address and stores that address on the device. For a
physical-device build or device setup, use the API base address reachable
from the phone, for example:

```text
http://<host-LAN-IP>:3001/api
```

Replace `<host-LAN-IP>` with the IPv4 address of the machine running the
Nibhrito API on the same LAN/Wi-Fi as the device. Do not commit a personal IP
to the repository.

For packaging, the variable is optional: if it is unset, CI emits a warning
and the Android app opens its server-connection form rather than embedding a
loopback URL. The regular browser development fallback remains
`http://localhost:3001/api`. Capacitor's Android WebView is configured to
allow mixed-content requests for a user-configured HTTP LAN API; use HTTPS
for hosted endpoints where possible. Keep the phone and API host on the same
network when using a private LAN address.

### Verification evidence

| Check | Result |
|---|---|
| Local `pnpm typecheck` | Passed; 14 Turbo tasks. |
| Local `pnpm lint` | Passed; API and web lint tasks, no warnings or errors. |
| Local `pnpm build` | Passed; 10 workspace package builds and static Next.js export. |
| Local `pnpm test` | Passed; 15 Turbo tasks, including API 7 files / 28 tests, context engine 18, contracts 4, embeddings 3, AI providers 13. |
| Local `pnpm --filter @nibhrito/api test` | Passed separately; 7 files / 28 tests, including chat, SSE, PIN and database integration coverage. |
| Export files | Present: `apps/web/dist/index.html` and `apps/web/dist/sessions/view/index.html`; both are copied into the generated Capacitor assets. |
| Android route test | Installed APK opened `/sessions/view/index.html?id=new` and rendered the create-conversation form. Capacitor's route links now include the explicit nested `index.html` path. |
| Android HTTP test | With `android.allowMixedContent: true`, WebView attempted `http://10.0.2.2:3001/api/sessions` and returned `ERR_CONNECTION_REFUSED` in this sandbox; it no longer returned `ERR_CLEARTEXT_NOT_PERMITTED`. The sandbox emulator could not reach its host API, so full API-backed creation remains unverified here. |
| Local Capacitor CLI | `cap --version` reported `6.2.3`. |
| Local `cap add android` | Passed from a clean target. |
| Local `cap sync android` | Passed; both exported HTML files were copied into `android/app/src/main/assets/public`. |
| Android CI SDK setup (run #21) | Passed; the log shows `packages: platform-tools`. |
| Android CI dependency install (run #21) | Passed. |
| Android CI API URL validation | Optional when packaging; if unset, the native app asks for a device-reachable API URL. Malformed explicitly supplied URLs still fail validation. |
| Android CI run #25 / APK artifact | Passed; `app-debug.apk` verified at 3.9 MB and uploaded as `nibhrito-debug-apk` (artifact ID `15688290475`). |

The follow-up Verify workflow completed successfully in [Verify run #79](https://github.com/samredwings/Nibhrito/actions/runs/47039303629): migration deploy, seed idempotency, typecheck, production build, workspace tests, and the explicit database-backed API integration command all passed. The Android APK build and artifact upload also passed in [Android run #25](https://github.com/samredwings/Nibhrito/actions/runs/47039303574). The previous Batch 2.3 corpus retrieval deferral remains unchanged. No corpus, character import, visual
profile, speech, image-generation or job-system work is included in this batch.


### Batch 2.4 packaging continuation

The user deferred LAN API configuration and requested that the remaining Android packaging work proceed. `NEXT_PUBLIC_API_URL` remains optional for packaging; when absent, the native app prompts for a device-reachable API URL rather than embedding localhost. When supplied, scheme, loopback and `/api` validation remain enforced. The workflow still requires a nonempty `app-debug.apk` and uploads it with `if-no-files-found: error`. The runtime fix and local emulator evidence are recorded in the Android debug APK section below.


### Android debug APK runtime fix (2026-12-03)

The installed debug APK was reproduced on an Android 15 emulator. The initial
request failed with `net::ERR_CLEARTEXT_NOT_PERMITTED` for
`http://localhost:3001/api/sessions`; this showed that WebView mixed-content
policy blocked the HTTP API call before it reached a server. A second issue
was found in Capacitor's nested static routing: `/sessions/view?id=new` did
not resolve to the exported nested page, while
`/sessions/view/index.html?id=new` did. Home-page links and the post-create
navigation now use the explicit static path. The new-conversation screen
shows the API connection form when no native API URL is configured and
recovers by retrying creation after a server address is saved.

Capacitor is configured with `android.allowMixedContent: true` for
user-configured local HTTP API addresses. The native API resolver rejects
loopback build URLs and asks for a device-reachable server address; no
personal IP is embedded. The generated Android project remains untracked
because CI creates it with `cap add android`.

| Runtime check | Result |
|---|---|
| `pnpm --filter @nibhrito/web typecheck` | Passed. |
| `pnpm --filter @nibhrito/web exec vitest run src/lib/api-config.test.ts` | Passed; 6 tests. |
| `pnpm typecheck` | Passed; 14 Turbo tasks. |
| `pnpm --filter @nibhrito/web build` | Passed; static export generated. |
| `cap sync android` + `./gradlew assembleDebug` | Passed. |
| Debug APK install on Android 15 emulator | Passed; package installed and app launched. APK size: 3.9 MB. |
| New conversation navigation | Passed; tapping the home link opened the create-conversation form. |
| API connectivity | Mixed-content block resolved; sandbox emulator's request to the host API returned `ERR_CONNECTION_REFUSED`, so end-to-end character/session creation could not be verified in this environment. A real phone still needs the API host's LAN IP or an HTTPS API URL. |
| `pnpm test` | API integration suite stopped at its safety guard because `DATABASE_URL` for a disposable test database was not provided. Other package suites passed. |

The Batch 2.3 corpus retrieval deferral remains unchanged. No corpus schema,
ingestion, retrieval, or unrelated feature work is included.



### CI artifact evidence (2026-12-03)

- Android runtime fix commit: [`f6b44d3065d14655a367e390e8a91386414c68c8`](https://github.com/samredwings/Nibhrito/commit/f6b44d3065d14655a367e390e8a91386414c68c8) (`fix(android): repair API connection and static routing`).
- Batch 2.5 implementation commit: [`d5d19674d0caeb1ad6ad03b0f2b35f0db5f2827f`](https://github.com/samredwings/Nibhrito/commit/d5d19674d0caeb1ad6ad03b0f2b35f0db5f2827f). Verify run #85 and Android run #29 both completed successfully.
- Batch 2.5 closeout commit: [`d723598cd86ed8e59868f7bc5c41fb94adfac5b0`](https://github.com/samredwings/Nibhrito/commit/d723598cd86ed8e59868f7bc5c41fb94adfac5b0). Verify run #86 completed successfully.

## Batch 2.5 re-audit fixes (2026-12-04)

Implemented the five ordered work orders from the 2026-12-03 re-audit at
`8d8ca08210710b829e4b707928b39a70584e7fe3`. No new features or deferred gaps
were included.

| Work order | Change | Verification |
|---|---|---|
| F-01 / D-10 | Removed the duplicate `apps/web/src/app/sessions/page.tsx` route. Existing navigation uses the statically exported sessions view. | Web production build and lint passed. |
| F-02 / D-01 | Centralized Prisma known-request error handling: `P2025` returns 404; `P2002` and `P2034` return 409. | Four database-backed missing-resource PATCH/DELETE regressions and API lint passed. |
| F-03 / D-02 | Deduplicated `SceneState.presentIds` when a participant is added again. | Database-backed remove/re-add regression with a stale legacy entry passed. |
| F-04 / D-03, D-04 | Renamed conflicting inferred schema types to `SendMessagePayload`, preserving schema value exports. | Type-only import coverage, contracts tests and workspace typecheck passed. |
| F-05 / D-09 | Changed both CI workflows to use `pnpm install --frozen-lockfile`. | Frozen install passed with the checked-in lockfile unchanged. |

### Batch 2.5 final verification

- `pnpm install --frozen-lockfile` — passed.
- `pnpm typecheck` — passed; 14 Turbo tasks.
- `pnpm build` — passed; 10 workspace builds, including Next.js static export.
- `pnpm test` — passed; 72 tests across 18 test files, including 33 API tests against disposable PostgreSQL.
- API lint and web lint — passed.
- `git diff --check` — passed.

The low-severity O-01 observation remains unchanged: the API connection form
validates URL format but does not check reachability before saving. The seven
deferred gaps from the re-audit remain deferred.

## Batch 2.6 repository audit and fixes (2026-12-04)

The audit started from Batch 2.5 closeout commit
`d723598cd86ed8e59868f7bc5c41fb94adfac5b0`. It found three behavior defects
and two documentation issues.

| Priority | Finding | Resolution |
|---|---|---|
| P0 | Wildcard CORS allowed browser origins outside the local app to invoke the unauthenticated first-run profile setup route. Omitting CORS response headers alone would not prevent the browser request from causing a side effect. | Added an exact-origin allowlist and request-level 403 rejection for untrusted `Origin` values. Defaults cover localhost development and Capacitor origins; separately hosted frontends can be listed with `NIBHRITO_CORS_ORIGINS`. Added regression tests for rejection and the Capacitor preflight path. |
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
- A user-written scene situation and intensity control before activation. (The consent control described in the original implementation was subsequently disabled; see the current-state note below.)
- Adult-only gate: every session participant must have a character profile age of 18 or older; unknown ages are rejected. (This was the historical behavior and has since been disabled; age eligibility is parked in `docs/PARKING_LOT.md`.)
- Persisted scene activation, completion timestamp, and ordered transition audit records. Historical consent state may remain in stored records but is not enforced.
- API controls for start, intensity changes, next phase, immediate aftercare, completion, and transition-history retrieval. Conditional updates prevent concurrent advance clicks from recording the same phase twice.
- Conversation UI controls for situation, intensity, progression, aftercare, and completion. Age is no longer collected in the active character flow.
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
character profiles total); each profile requires a name. Age entry is removed
from this active form. All profiles are created and attached to one session through the
existing multi-character session API. No schema or migration changes were needed.

The F-11 embedded Three.js runtime now receives the Nibhrito character count as
`partnerCount`. The player is implicit in the imported runtime, so two character
profiles produce `partnerCount=2` and a three-person scene. The launcher shows
the total party size and blocks casts outside the runtime's one-to-four partner
range rather than silently dropping participants. Age eligibility, scene consent,
and likeness-consent checks are disabled and listed in docs/PARKING_LOT.md.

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
- Full API suite: 58 passed across 10 files (including provider-controls coverage), using an isolated disposable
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

## Batch 3.3 — Local PIN authentication parked (historical)

- Unmounted `localAuth` from the global `/api` route chain; API endpoints no longer require a local PIN in production.
- Removed PIN prompts and PIN headers from the home screen, character library/editor/creator, story builder, session creation/chat, and provider settings.
- Removed PIN caching and header injection from the shared web API client.
- `/api/auth/status` reports `required: false`; PIN middleware, hashing/throttling code, and profile setup/verification endpoints remain available for future reactivation.
- Added production-route regression coverage and updated the database-backed chat-loop test to run without a PIN.
- The original report below said adult-content safeguards remained active. That statement was superseded on 2026-12-08: age eligibility, adult confirmation, scene consent, and likeness confirmation are disabled and parked. `intimateModeEnabled` remains only as scene lifecycle state. See `docs/PARKING_LOT.md`.

## Master blueprint progress review (2026-12-08)

Reviewed against the source at `c14abbe`. Status is conservative: a task is
marked done only where its implementation and acceptance evidence are both
available. These are task states, not phase approvals; **no phase exit gate is
recorded as passed**.

| Task | State | Current evidence / next work |
| --- | --- | --- |
| T-01 Backup, branch, freeze | Partial | `main` is active and current work is pushed. No `pre-v2`/`v2-main` pair or rehearsed full-repository restore is recorded. |
| T-02 Build matrix | Partial | On 2026-12-08, Verify run [#48118617969](https://github.com/samredwings/Nibhrito/actions/runs/48118617969) passed frozen install, migrations, seed idempotency, typecheck, production build, full workspace tests, and DB-backed API integration. Android debug APK run [#48116273959](https://github.com/samredwings/Nibhrito/actions/runs/48116273959) passed on the web PIN-gate commit. Production audit, clean Android install on a physical device, and the complete build matrix remain to be recorded. |
| T-03 Feature inventory | Partial | Batch notes exist, but there is no complete feature-by-feature screen → API → DB → response inventory. |
| T-04 Hygiene and drift | Partial | Workspace uses pnpm 10; frozen install passes and production audit reports no known vulnerabilities. Secret-history scan and migration-drift audit remain unverified. |
| T-05 Contracts and domain | Partial | Shared contracts are consumed by the app. The `@nibhrito/domain` package exists but has no application imports; domain rules are not yet extracted into the live routes, and duplicate inline schema removal is not complete. |
| T-06 Context engine | Done | Deterministic context builder and budget/ranking/ordering tests are present; the prior Batch 2.11 verification records the context-engine suite passing. Tests were not rerun in this review. |
| T-07 Provider gateway | Done | Ollama and compatible adapters, streamed generation, typed errors and provider controls are implemented; prior provider/API verification is recorded in the batch log. |
| T-08 Send-message pipeline | Partial | Context → provider → persisted reply and provider metadata work. The context audit is not stored on assistant `Message` rows or returned by `GET /messages`, so the blueprint audit acceptance is unmet. |
| T-09 Memory/lorebook injection and audit | Partial | Retrieval and prompt injection are implemented and response metadata includes retrieved IDs. A persisted block/slot/source/token audit is missing. |
| T-10 Rolling summary | Partial | `summaryMessageCount` makes compaction incremental and the prior summary is retained as the base. The 200-message budget acceptance and database-level concurrency/restart behavior are not verified by the current test evidence. |
| T-11 Phase-1 E2E suite | Partial | API integration coverage exists. A complete restart-survival, provider-failure and ownership suite satisfying the blueprint gate is not recorded as passing. |
| T-12 Corpus ingestion | Partial | PDF/CSV text is extracted and approved entries are stored in app-private IndexedDB. There is no server ingestion job or persisted searchable corpus pipeline. |
| T-13 Corpus retrieval | Partial | Approved local snippets can be retrieved client-side and injected into context slot 7. Retrieval is client-supplied; server-side ingestion, scope validation and persisted audit are not implemented. |
| T-14 Bengali guide/evaluation | Partial | Bengali language guidance exists. The fixed 10-scenario owner-scored rubric is not recorded. |
| T-15 Story-first mode | Partial | Import, character extraction and continuation are implemented with cloud-processing disclosure. Imported beats in a persisted audit and explicit divergence acceptance are not verified. |
| T-16 Ensemble/knowledge scope | Partial | Multi-character sessions and `ALL`/`SESSION_ONLY` memory filtering exist. The three-character private-fact leak test is not recorded as passing. |
| T-17 Relationship/learning queue | Planned | Static relationship and trait profile fields exist; progression and a review/reject learning queue are not implemented end to end. |
| T-18 Voice notes | Partial | Browser STT/TTS drivers exist as package primitives. The full capture → message pipeline → persisted turn → interrupt flow is not integrated. |
| T-19 Voice call mode | Planned | No continuous-call UI and lifecycle acceptance flow is implemented. |
| T-20 POV scene and scene engine | Partial | Persisted scene state, phase/intensity transitions, and the standalone Carnal Roulette runtime exist. Nine runtime contract tests cover local Three.js/GLTF loading, parent-window identity, character cast mapping, 1 Hz clock/reset, opt-in action filtering, recording URL cleanup, and script/DOM integrity. Full browser/device visual acceptance, GPU/thermal behavior, and full runtime-to-session persistence are not verified. |
| T-21 Image adapter/consistency | Partial | Portrait upload and media helper code exist. A generation adapter and scored same-character consistency set are missing. |
| T-22 Avatar call | Partial | An audio-reactive avatar helper exists; a stable 60-second call experience is not implemented or verified. |
| T-23 Job worker | Partial | Generation-job schema and `/api/jobs` routes are mounted. No queue worker currently executes queued jobs or provides end-to-end cancellable/idempotent processing. |
| T-24 Full export/import | Partial | Full API backup export/import routes are mounted and validate/transactionally upsert supported records. Automated full fresh-install restore, referential integrity for every relation, and a rehearsal on a clean database are not yet evidenced. |

### Blueprint governance gaps

- The tracked master Markdown starts mid-§06 and omits §01–§05; the HTML copy
  also starts mid-section. Recover these requirements from an authoritative
  source before treating the blueprint as a complete specification.
- The blueprint refers to `FEATURES.v2.md`, but that file is not present in the
  repository. The task status above is therefore the current implementation
  snapshot, not a replacement feature specification.
- The review checks passed: frozen install, typecheck, production build,
  production dependency audit and `git diff --check`. Tests and Android build
  were not run as part of this review.

## Security follow-up — local PIN and LAN exposure (2026-12-08)

The former Batch 3.3 PIN-parking decision is superseded. The current code has
an optional global browser setup/unlock gate tied to
`NIBHRITO_REQUIRE_LOCAL_PIN=true`. The PIN remains in browser memory only and
is attached to shared API calls, older-message requests, streamed chat, and
provider-settings requests. `/api/auth/status` reports the actual deployment
flag.

The server defaults to loopback. LAN binding is rejected unless PIN
enforcement is enabled and a local profile PIN already exists. Configure the
PIN on loopback first, then restart with
`NIBHRITO_API_HOST=0.0.0.0` and
`NIBHRITO_REQUIRE_LOCAL_PIN=true`. The development auth bypass is restricted
to loopback and is rejected for an exposed listener. Five failed PIN attempts
from one client address trigger a 60-second in-process lockout.

Regression coverage was added for the auth status, browser PIN header
injection, attempt lockout, host exposure policy, and LAN development-bypass
rejection. Verify run
[#48118617969](https://github.com/samredwings/Nibhrito/actions/runs/48118617969)
passed on `d225a5e`: frozen install, migrations, seed idempotency, typecheck,
production build, full workspace tests, and the database-backed API loop.
The web-auth commit `a95b66c` also passed Android debug APK build
[#48116273959](https://github.com/samredwings/Nibhrito/actions/runs/48116273959).

The limiter is intentionally in-process and suitable only for this
single-instance local deployment; it is not distributed multi-user rate
limiting. Multi-user accounts and recovery flows remain out of scope.

