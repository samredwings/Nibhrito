ersisted corpus repository, no ingestion path, and no corpus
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

- Commit on `main`: `f6b44d3065d14655a367e390e8a91386414c68c8` (`fix(android): repair API connection a
### Batch 2.5 re-audit fixes (2026-12-04)

Implemented the five ordered work orders from the 2026-12-03 re-audit at
`8d8ca08210710b829e4b707928b39a70584e7fe3`. No new features or deferred gaps
were included.

| Work order | Change | Verification |
|---|---|---|
| F-01 / D-10 | Deleted the stale `apps/web/src/app/sessions/page.tsx` route. Existing navigation remains on `/sessions/view/index.html?id=...`; no source imports or links to the deleted route remain. | `pnpm --filter @nibhrito/web build` and `pnpm --filter @nibhrito/web lint` passed. |
| F-02 / D-01 | Centralized Prisma known-request error handling: `P2025` returns 404; `P2002` and `P2034` return 409. Character PATCH/DELETE now allow unexpected Prisma errors to reach the middleware instead of converting them to generic 500 responses. | Added four database-backed route regressions for nonexistent session/character PATCH and DELETE; all passed. API lint passed. |
| F-03 / D-02 | Participant addition now reads the existing `presentIds`, deduplicates with a `Set`, and writes the normalized list through the scene-state upsert. | Added a database-backed remove/re-add regression with a stale legacy presence entry; it failed before the fix and passed after. |
| F-04 / D-03, D-04 | Renamed inferred types in both message schema modules to `SendMessagePayload`; kept schema values as `SendMessageSchema` and `SendMessageInputSchema`. | Added type-only import coverage and schema parsing assertions; contracts tests and workspace typecheck passed. |
| F-05 / D-09 | Replaced `--no-frozen-lockfile` with `--frozen-lockfile` in both Verify and Android workflows. | `pnpm install --frozen-lockfile` passed with the checked-in lockfile unchanged. |

#### Final local verification

The complete post-fix gate ran against the published code commit on `main`:

- `pnpm install --frozen-lockfile` — passed; lockfile already up to date.
- `pnpm typecheck` — passed; 14 Turbo tasks.
- `pnpm build` — passed; 10 workspace builds, including Next.js static export.
- `pnpm test` — passed; 15 Turbo tasks, 72 tests across 18 test files, including 33 API tests against the isolated `nibhrito_test` PostgreSQL database.
- `pnpm --filter @nibhrito/api lint` — passed.
- `pnpm --filter @nibhrito/web lint` — passed with no warnings or errors.
- `git diff --check` — passed.

The low-severity O-01 observation remains intentionally unchanged: the API
connection form validates the URL format but does not verify reachability
before saving. The seven deferred gaps listed in the re-audit are also out of
scope and remain deferred.
