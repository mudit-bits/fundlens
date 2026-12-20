# FundLens

Indian venture capital intelligence. See `docs/SPEC.md` for the full plan.

Stack: Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Supabase, Vercel.

## Run locally (PowerShell)

```powershell
npm install
Copy-Item .env.example .env.local   # then fill in the values in .env.local
npm run dev                          # open http://localhost:3000
```

## Environment variables

| Name | Where it is used | Required |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser and server | yes (from Phase 2) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser and server | yes (from Phase 2) |
| `SUPABASE_SECRET_KEY` | server only | yes (from Phase 2) |
| `ANTHROPIC_API_KEY` | server only | no |
| `ANTHROPIC_MODEL` | server only | no (default `claude-haiku-5-5`) |

`.env.local` is ignored by Git. Never put a secret in a `NEXT_PUBLIC_` variable.

## Database (Supabase, hosted; no Docker)

Schema changes live in `supabase/migrations/`. Allowed sectors, stages, geographies and
fund types are defined once in `lib/taxonomy.ts` and enforced by CHECK constraints in the
migration: change both together.

```powershell
npx supabase login                                   # once per computer
npx supabase link --project-ref YOUR_PROJECT_REF     # once per clone
npx supabase db push --remote --dry-run              # preview
npx supabase db push --remote                        # apply new migrations
npm run db:types                                     # regenerate types/database.ts (run from Git Bash; see note)
npm run db:check-security                            # public reads allowed, public writes rejected
npm run db:seed -- --validate                        # check data/funds.json only
npm run db:seed                                      # upsert data/funds.json (safe to re-run)
```

`supabase/tests/rls_check.sql` can be pasted into the Supabase SQL Editor. It checks the
hidden-contact policy and constraints, then cancels itself so nothing is saved.

Note: in Windows PowerShell 5.1, `>` writes UTF-16, which breaks `types/database.ts`.
Run `npm run db:types` from Git Bash, or in PowerShell use
`npx supabase gen types --lang=typescript --remote --schema public | Out-File -Encoding utf8 types/database.ts`.

## Tests

```powershell
npm test                     # unit tests: filters, search, sorting, paging, currency
npm run build                # the browser tests run against a production build
npx playwright install chromium   # once per computer
npm run test:e2e             # browser tests at desktop (1280x800) and mobile (390x844) sizes
```

The browser tests read the live Supabase data seeded from `data/funds.json`.

## Scripts

- `npm run dev`: development server
- `npm run build`: production build
- `npm run lint`: ESLint
- `npm run typecheck`: generate route types and run TypeScript
