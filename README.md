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
| Frontend | Next.js 14, React 18, TypeScript |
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
# Install dependencies
pnpm install

# Setup database
cd apps/api && npx prisma migrate dev && npx prisma generate

# Start development
pnpm dev
```

## Use your OpenRouter account

Nibhrito already includes an OpenRouter-compatible streaming adapter. To use your account, configure these variables on the **API server only** (not in the Next.js web app):

```bash
OPENROUTER_API_KEY=your_openrouter_key
OPENROUTER_MODEL=provider/model-id
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_SITE_URL=https://your-nibhrito-web-origin.example
OPENROUTER_APP_NAME=Nibhrito
```

Choose the model ID from [OpenRouter's model catalogue](https://openrouter.ai/models). Store `OPENROUTER_API_KEY` in your host's secret/environment-variable manager; do not commit it, add it to a browser `NEXT_PUBLIC_*` variable, or place it in a Hugging Face Space's client-side HTML. Then run `pnpm --filter @nibhrito/api db:seed` once to add any missing built-in provider records. Open Nibhrito, enter your local PIN, and select **Make default** beside OpenRouter in **AI Connection**. Its key remains on the API server; chat and story text is sent to OpenRouter when it is selected.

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