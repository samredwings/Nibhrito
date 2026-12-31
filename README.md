# Nibhrito

A local-first private narrative companion and continuity engine for Android.

## Overview

- **Platform**: Android (Capacitor) + Desktop browser
- **Architecture**: Monorepo — Next.js (web) + Express (API) + Prisma (ORM)
- **Deployment**: Local-first (Ollama/GGUF) with optional cloud providers
- **Privacy**: Single-user, offline-capable, no required cloud services

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15, React 18, TypeScript |
| API | Express, TypeScript, Zod |
| Database | PostgreSQL (required by the current Prisma schema) |
| ORM | Prisma |
| Mobile | Capacitor |
| AI | Ollama (local), HuggingFace, OpenRouter |

## Documentation

- `docs/product/master-blueprint-v2.md` — Full feature catalogue
- `docs/product/parallel-build-playbook-v1.md` — Development lanes and ownership

## Quick Start

```bash
# Copy apps/api/.env.example to apps/api/.env and set DATABASE_URL.
# Copy apps/web/.env.example to apps/web/.env.local if you need to change the API URL.
pnpm install
pnpm --filter @nibhrito/api exec prisma migrate dev --schema=prisma/schema.prisma
pnpm dev
```

The API listens on `127.0.0.1` by default and does not require a PIN on loopback. To enable trusted LAN access, first start the API on loopback and create the local PIN from the web app. Then restart the API with both `NIBHRITO_API_HOST=0.0.0.0` and `NIBHRITO_REQUIRE_LOCAL_PIN=true`. The API refuses a non-loopback bind unless PIN enforcement is enabled and a profile PIN already exists. Configure `NIBHRITO_CORS_ORIGINS` with the exact web app origin(s) used by your browser/device. The web app prompts for first-time PIN setup or unlock and sends `X-Local-PIN` only from in-memory state; reloading the page requires unlocking again. Five incorrect attempts from one client address cause a 60-second lockout.

## Cloud deployment (single-owner)

See [`docs/deployment/render-vercel.md`](docs/deployment/render-vercel.md) for the Render API + Supabase PostgreSQL + Vercel static frontend setup. Cloud hosting does not add user accounts or Supabase Auth: it provisions the existing single LocalProfile PIN before the public API listener starts.

## Use your OpenRouter account

Nibhrito already includes an OpenRouter-compatible streaming adapter. To use your account, configure these variables on the **API server only** (not in the Next.js web app):

```bash
OPENROUTER_API_KEY=your_openrouter_key
OPENROUTER_MODEL=provider/model-id
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_SITE_URL=https://your-nibhrito-web-origin.example
OPENROUTER_APP_NAME=Nibhrito
```

Choose the model ID from [OpenRouter's model catalogue](https://openrouter.ai/models). Store `OPENROUTER_API_KEY` in your host's secret/environment-variable manager; do not commit it, add it to a browser `NEXT_PUBLIC_*` variable, or place it in a Hugging Face Space's client-side HTML. Then run `pnpm --filter @nibhrito/api db:seed` once to add any missing built-in provider records. Select **Make default** beside OpenRouter in **AI Connection**. Its key remains on the API server; chat and story text is sent to OpenRouter when it is selected. Imported stories show a processing confirmation before analysis.

## Project Structure

```
apps/
  api/          — Express API server
  web/          — Next.js frontend + Capacitor Android shell
packages/
  contracts/    — Shared types and Zod schemas
  context-engine/ — Memory and prompt assembly
  ai-providers/ — AI provider adapters
  domain/       — Business logic types
  media/        — File handling and asset storage
  speech/       — Voice interfaces (STT/TTS)
  bengali-corpus/ — Bengali text processing
docs/
  product/      — Blueprints and playbooks
  architecture/ — ADRs and RFCs
  lanes/        — Lane briefs for AI agents
tests/
  unit/         — Unit tests
  integration/  — API integration tests
  e2e/          — End-to-end tests
```

## License

Private — personal use only.
