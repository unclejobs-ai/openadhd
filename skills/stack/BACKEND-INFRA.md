# Backend, data and hosting — managed, simple, recoverable

## 1. Default shape
One app (frontend + API routes or a small server) + one managed database + managed auth + a payment provider + error tracking. Add a queue/background jobs only when a request would take > a few seconds.

## 2. Data
- Model the 3–6 core things first (users, the main object, its versions/outputs, payments). Write the relations down before tables.
- Postgres is the boring default (Supabase, Neon); Convex if you want realtime and server functions in one; SQLite for local-first or tiny tools.
- Migrations in the repo; never edit production by hand.
- **Backups are only real once a restore has worked** (owner canon A28).

## 3. Auth and money
- Hosted auth (Clerk, Supabase Auth, Better Auth). Never store passwords yourself.
- Payments through a provider; prefer a merchant of record (Polar, Paddle, Lemon Squeezy) so global tax is handled.
- Every money / credit / external write and every webhook handler is idempotent (same key twice → happens once); retry with exponential backoff + jitter (canon A29).

## 4. Hosting choices (pick the boring one that fits)
| Shape | Good default |
|---|---|
| Next.js / web app | Vercel (preview per PR) |
| Long-running server, websockets, workers | Fly.io, Railway or Render |
| Edge functions, static sites, R2 storage | Cloudflare |
| Database | Supabase / Neon (Postgres), Convex |
| Files | S3-compatible storage (Cloudflare R2, Supabase Storage) |
| Desktop app updates | Sparkle feed + files on public HTTPS (GitHub Releases or R2) |

## 5. Environments and secrets
dev / preview / production, each with its own database and keys. Secrets live in the host's secret manager; `.env.example` lists names only; `openadhd check` scans for leaked keys (and run gitleaks before going public).

## 6. Observability (minimum)
Error tracking (Sentry) from the first deploy; structured logs written to a file or service the agent can read; one health check; alerts that actually reach you — a job that fails silently counts as not existing (canon A28).

## 7. Cost guardrails
Set billing alerts on every provider on day one; cap AI API spend per user; prefer usage-based tiers until there are users.
