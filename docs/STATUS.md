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
