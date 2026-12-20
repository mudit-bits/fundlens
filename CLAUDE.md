# FundLens: working rules

FundLens is an Indian venture capital intelligence web app. The full plan is in `docs/SPEC.md`. Read it before starting any phase.

## How we work

- Implement only the phase I ask for. Do not start the next one.
- Inspect the existing code before changing it.
- Show me a short plan before a new phase and wait for my approval.
- When a phase is finished: test it, tell me what you tested and what you could not, commit, and stop.
- Never say something works unless you tested it.
- I am fairly new to web development. Explain any step I must do myself with exact commands.
- My computer runs Windows. Give me PowerShell commands.

## Code

- Keep it simple. This is an MVP. Avoid unnecessary abstractions, dependencies and state libraries.
- Use proper TypeScript types. Avoid `any`.
- Use the current stable Next.js and check its docs before using version-specific APIs. For example, `proxy.ts` has replaced `middleware.ts`.
- Include loading, empty and error states.
- If a feature is taking too long, propose a simpler working version.

## Data

- Never invent investor information. Leave unknown values null.
- Every factual claim about a fund needs a source URL.
- Never guess email addresses.

## Security

- Secrets stay on the server. Never put them in a `NEXT_PUBLIC_` variable, in code or in Git.
- Use Supabase publishable and secret keys, not the legacy `anon` and `service_role` keys.
- Do not ask me to paste secrets into the chat. Tell me which line to fill in `.env.local`, and do not print its values.
- Every table has Row Level Security and explicit grants.
- Ask before deleting data, resetting the database or force-pushing.
