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

## Scripts

- `npm run dev`: development server
- `npm run build`: production build
- `npm run lint`: ESLint
- `npm run typecheck`: generate route types and run TypeScript
