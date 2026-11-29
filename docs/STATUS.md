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

## Batch 2.2 commit evidence

Output of `git log --oneline -11` on `main`:

```text
d824b01 docs: link complete Batch 2.2 CI evidence
8072313 docs: record seed idempotency assertion
3074430 ci: assert seed reruns do not add database rows
de09921 docs: record Batch 2.2 verification and deferrals
0859afa ci: run the explicit database-backed API gate
2fd0337 fix: preserve API dependency version
420f9e6 fix: generate Prisma client before database seeding
b589966 ci: verify database seed is idempotent
f9dcd8c test: align auth status expectation with PIN gate
b15edba T-10: seed a reusable first conversation
921faf1 T-09: restore auth state and clean integration profile
```
