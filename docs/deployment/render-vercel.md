# Nibhrito cloud deployment (single-owner)

This deployment keeps Nibhrito's existing single-owner model. It does **not** add user accounts, registration, password reset, Supabase Auth, or multi-user identity. PostgreSQL stores the existing `LocalProfile`; the public API requires its PIN on every protected request.

## Services

- **Vercel:** static Next.js export from `apps/web`.
- **Render:** Express API from the root `render.yaml` Blueprint.
- **Supabase:** PostgreSQL only. Supabase Auth is not used.
- **AI providers:** configure OpenRouter or Hugging Face secrets on the API service only when needed. Ollama's `127.0.0.1` default refers to the API container, not a computer or phone on your network.

## 1. Create the database

Create a Supabase project and copy its PostgreSQL connection string. Store it as `DATABASE_URL` in Render; do not put it in a `NEXT_PUBLIC_*` variable or commit it. Use a connection method reachable from Render and require TLS (`sslmode=require`). The deployment runs `prisma migrate deploy` at startup; do not run `prisma migrate dev` against production.

## 2. Deploy the API to Render

Create a Blueprint from this repository and use the root `render.yaml`. The Blueprint builds the API and its workspace dependencies, applies Prisma migrations during startup, and checks `/health`.

Set these values when Render prompts for the `sync: false` variables:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase PostgreSQL connection string |
| `NIBHRITO_CORS_ORIGINS` | Exact Vercel site origin, for example `https://nibhrito.example.com` (scheme + host only; no path or trailing slash) |
| `NIBHRITO_INITIAL_OWNER_PIN` | A strong, unique 8-64 character owner PIN/passphrase for first-time provisioning |

The Blueprint also sets `NODE_ENV=production`, `NIBHRITO_API_HOST=0.0.0.0`, and `NIBHRITO_REQUIRE_LOCAL_PIN=true`. Do not disable PIN enforcement or bind this API publicly without it.

### One-time owner bootstrap

On startup, before opening the listener, the API reads `NIBHRITO_INITIAL_OWNER_PIN`. If `LocalProfile` is empty, it hashes the value with the existing scrypt helper and creates the single owner profile in a serializable transaction. If a profile already exists, the value is ignored and the existing PIN is preserved. The plaintext value is removed from the running Node process environment after it is read.

After the first successful deployment and confirmation that `/api/auth/status` reports `configured: true`, remove `NIBHRITO_INITIAL_OWNER_PIN` from the Render service's saved environment settings. Removing the saved variable does not delete or change the database profile. Store the PIN in a password manager. If the variable is absent and no profile exists, a public bind is refused before the API starts; the public first-run setup endpoint cannot be used to claim an unconfigured cloud instance.

The normal local first-run flow remains unchanged: a loopback-only server can create its profile through the app, and a trusted LAN bind still requires an existing profile plus `NIBHRITO_REQUIRE_LOCAL_PIN=true`.

## 3. Deploy the static frontend to Vercel

Create a Vercel project for this repository with:

- **Root Directory:** `apps/web` (leave inclusion of files outside the root directory enabled so the pnpm workspace packages and root lockfile are available).
- **Framework Preset:** Other (leave the framework unset). Nibhrito is exported as a static site; do not select the Vercel Next.js adapter.
- **Output Directory:** `dist`.
- The checked-in `apps/web/vercel.json` supplies the workspace install command, the filtered build command, and `dist` as the static export directory.

The project must use the **Other** preset because the Next.js build writes static files to `apps/web/dist`, while its Next build manifest stays in `.next`. Selecting the Next.js adapter while forcing `dist` as the output directory makes Vercel search for `dist/routes-manifest.json` and fail with `NEXT_NO_ROUTES_MANIFEST`. The current Vercel project has been configured for static output and the production routes have been smoke-tested.

Set the Vercel Production Environment Variable:

`NEXT_PUBLIC_API_URL=https://<your-render-service>.onrender.com/api`

The value must be the full API base URL ending in `/api`. Redeploy after setting it; this value is embedded at build time. Add the final production domain (not a preview wildcard) to `NIBHRITO_CORS_ORIGINS` in Render. Add any preview origins explicitly only when you intend to allow them.

## 4. Build the Android APK against the same API

Add a GitHub Actions repository variable named `NEXT_PUBLIC_API_URL` with the same Render API base URL, ending in `/api`. The existing Android workflow validates this value and embeds it into the APK. Without it, Android asks for a device-reachable API URL at runtime.

## Operational limitations

- The Blueprint intentionally uses Render's Free plan for a low-cost preview. Free web services spin down after inactivity, can take about a minute to wake, and lose local filesystem changes on restart/redeploy; they do not support persistent disks. Do not treat this tier as an always-on production host for private data. Upgrade the service for reliable remote use.
- The current API media route stores media metadata and can delete files under a local `uploads` folder; it does not implement a binary upload endpoint or a Supabase/S3 object-storage adapter. Do not assume uploaded files are durable on Render Free. External object storage integration remains a separate implementation task.
- The PIN attempt limiter is in-process memory. A service restart clears its temporary lockout state. Use a strong, unique owner secret; do not reuse a PIN from another service.
- The API is publicly addressable on Render, so `NIBHRITO_CORS_ORIGINS` is browser-origin control, not a substitute for PIN authentication. Keep protected endpoints behind the PIN gate.
