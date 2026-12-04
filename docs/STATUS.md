bsent, the native app prompts for a device-reachable API URL rather than embedding localhost. When supplied, scheme, loopback and `/api` validation remain enforced. The workflow still requires a nonempty `app-debug.apk` and uploads it with `if-no-files-found: error`. The runtime fix and local emulator evidence are recorded in the Android debug APK section below.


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
- A user-written scene situation, intensity control, and explicit consent confirmation before activation.
- Adult-only gate: every session participant must have a character profile age of 18 or older; unknown ages are rejected. The existing character schema already rejects newly-created ages below 18.
- Persisted scene activation, consent state, completion timestamp, and ordered transition audit records.
- API controls for start, intensity changes, next phase, immediate aftercare, completion, and transition-history retrieval. Conditional updates prevent concurrent advance clicks from recording the same phase twice.
- Conversation UI controls for situation, intensity, consent, progression, aftercare, and completion.
- Active scene state and the user-written situation are passed into the context engine; the model is instructed to follow the persisted phase, respect boundaries, and only advance when the user advances it.

Verification in a fresh disposable PostgreSQL database:

- F-11 context-engine unit tests: 7 passed; scene context injection regression included.
- F-11 API integration tests: 6 passed; adult-age gate, consent gate, persisted situation, full intensity-8 progression, low-intensity progression, intensity changes, safe aftercare, completion, and transition audit covered.
- Mobile-sized browser smoke test: passed through setup, consent, intensity 8, INTRO → BUILD → INTIMATE → CLIMAX, immediate aftercare, completion, and visible persisted transition history; no page/console errors.
- Full workspace test suite: 93 tests passed across 20 test files (API 45, context engine 27, AI providers 13, contracts 5, embeddings 3).
- `pnpm build`: passed across 10 workspaces.
- `pnpm typecheck`: passed across 14 Turbo tasks.
- API lint, web lint, and `git diff --check`: passed.

Remaining F-11 work: richer boundary/preferences integration, model-evaluated phase progression from the narrative, scene templates, and additional safety/consent UX. The current engine is a deterministic control/state layer and does not itself generate explicit scene prose.
