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
- Corpus retrieval is still an empty list. `@nibhrito/bengali-corpus`, `@nibhrito/domain`, `@nibhrito/media` and `@nibhrito/speech` remain stubs.
- Provider selection resolves at runtime, but per-provider model choice is still environment-driven rather than stored per profile.
- PIN auth uses scrypt with in-process throttling. It is adequate for a single local user and is not a hardened multi-user authentication system.
- Voice, video, image generation, appearance consistency, export/import and the job system remain unimplemented.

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
`/sessions/[id]` is now `/sessions/view?id=<session-id>`, and
`/sessions/view?id=new` opens the create-conversation form. The page reads
`id` using `useSearchParams()` inside a `Suspense` boundary. This avoids an
unbounded dynamic segment that Next static export cannot emit without a
`generateStaticParams()` list, while retaining the existing chat component
and API contracts.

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
URL ending in `/api` and must not be a loopback address. For a physical-device
build, set it under **Settings → Secrets and variables → Actions → Variables**
to the API base address reachable from the device, for example:

```text
http://<host-LAN-IP>:3001/api
```

Replace `<host-LAN-IP>` with the IPv4 address of the machine running the
Nibhrito API on the same LAN/Wi-Fi as the device. Do not commit a personal IP
to the repository.

For this packaging pass, the variable is optional: if it is unset, CI emits a
warning and builds with the existing development fallback
`http://localhost:3001/api`. This allows Gradle to produce a debug APK for
installation/package validation, but that APK will not reach an API running
on the host machine from a physical Android device. Configure the LAN URL and
rebuild before using chat or other API-backed features on a physical device.
The regular web development fallback remains unchanged.

### Verification evidence

| Check | Result |
|---|---|
| Local `pnpm typecheck` | Passed; 14 Turbo tasks. |
| Local `pnpm lint` | Passed; API and web lint tasks, no warnings or errors. |
| Local `pnpm build` | Passed; 10 workspace package builds and static Next.js export. |
| Local `pnpm test` | Passed; 15 Turbo tasks, including API 7 files / 28 tests, context engine 18, contracts 4, embeddings 3, AI providers 13. |
| Local `pnpm --filter @nibhrito/api test` | Passed separately; 7 files / 28 tests, including chat, SSE, PIN and database integration coverage. |
| Export files | Present: `apps/web/dist/index.html` (4.9 KB) and `apps/web/dist/sessions/view/index.html` (5.3 KB). |
| Browser smoke test | `/sessions/view/?id=new` returned HTTP 200 and hydrated the create-conversation form in Chromium. |
| Local Capacitor CLI | `cap --version` reported `6.2.3`. |
| Local `cap add android` | Passed from a clean target. |
| Local `cap sync android` | Passed; both exported HTML files were copied into `android/app/src/main/assets/public`. |
| Android CI SDK setup (run #21) | Passed; the log shows `packages: platform-tools`. |
| Android CI dependency install (run #21) | Passed. |
| Android CI API URL validation (initial run #21) | The empty variable stopped the initial run. The packaging workflow was subsequently changed to warn and use the development fallback when the variable is absent; malformed explicitly supplied URLs still fail validation. |
| `assembleDebug` / APK artifact | Pending the workflow run triggered by the optional-variable change. Packaging can proceed without the LAN URL, but the resulting fallback-configured APK is not ready for physical-device API use. |

The normal Verify workflow on the Batch 2.4 source commit completed successfully
in [Verify run #72](https://github.com/samredwings/Nibhrito/actions/runs/46633131202):
migration deploy, seed idempotency, typecheck, production build, workspace tests,
and the explicit database-backed API integration command all passed. This does
not include the Android build, which remains blocked on the missing
`NEXT_PUBLIC_API_URL` repository variable above. The previous Batch 2.3 corpus
retrieval deferral remains unchanged. No corpus, character import, visual
profile, speech, image-generation or job-system work is included in this batch.


### Batch 2.4 packaging continuation

The user deferred LAN API configuration and requested that the remaining Android packaging work proceed. The Android workflow now treats `NEXT_PUBLIC_API_URL` as optional for APK packaging: when absent, it emits a warning and Next.js uses the existing `http://localhost:3001/api` fallback. When a value is supplied, scheme, loopback and `/api` validation remain enforced. This is a packaging-only allowance; the fallback APK cannot reach the host API from a physical device. Set the LAN URL and rebuild before relying on API-backed app features. The workflow still requires a nonempty `app-debug.apk` and uploads it with `if-no-files-found: error`.
