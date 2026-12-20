# FundLens: build specification

FundLens is an Indian venture capital intelligence and prospecting platform. Users discover funds, read sourced profiles, find publicly listed contacts, and match their startup to relevant investors.

**How to use this file:** it is built one phase at a time. Read all of it for context, but implement only the phase you are asked for.

## Stack

- Next.js (App Router, current stable version), TypeScript, Tailwind CSS
- shadcn/ui and Lucide icons
- Supabase (hosted PostgreSQL)
- Vercel (free plan)
- Claude API for matching, optional at runtime

## Phases

| Phase | What | Done when |
|---|---|---|
| 1 | Foundation and first deploy | Empty app is live on Vercel |
| 2 | Database | Migration applied, public read works, public write fails |
| 3 | Seed data | 10-15 reviewed funds in Supabase |
| 4 | Discover dashboard | Filters, search and sort work together |
| 5 | Investor profiles | Every fund has a working profile page |
| 6 | Saved investors | Bookmarks survive a browser restart |
| 7 | Investor matching | Works with and without a Claude API key |
| 8 | Website contact scanner | Works on the live Vercel URL |
| 9 | Quality assurance | Critical issues fixed, results reported |
| 10 | Production release | Live URL tested end to end |
| 11 | Optional: admin page | Only if requested |

---

## Phase 1: Foundation and first deploy

- The folder already contains `docs/` and `CLAUDE.md`. Keep both unchanged. If the Next.js installer refuses to run here or creates its own `CLAUDE.md`, scaffold in a temporary folder and move the files in. Keep any useful generated `AGENTS.md`.
- Use `app/`, `components/`, `lib/`, `types/` and `public/`.
- Set up shadcn/ui, Lucide icons, global styling and a small set of reusable components.
- Create a Supabase browser client (publishable key) and a server-only admin client (secret key).
- Import `server-only` in every module that reads a secret.
- Create `.env.example` with these names and no values:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY`
  - `ANTHROPIC_API_KEY` (optional)
  - `ANTHROPIC_MODEL` (optional, default `claude-haiku-5-5`)
- Make sure `.env.local` is ignored by Git and `.env.example` is not.
- Confirm it runs locally, then walk me through pushing to GitHub and deploying to Vercel.

## Phase 2: Database

Write SQL migrations in `supabase/migrations/` and give me the commands to apply them to the hosted project. Do not use Docker or a local Supabase stack.

**funds**
- `id` uuid primary key
- `slug` text, unique, not null
- `name` text, not null
- `aliases` text[] (former names, e.g. Sequoia Capital India for Peak XV)
- `fund_type` text, nullable
- `website`, `description`, `location`, `investment_thesis` text, nullable
- `sectors`, `stages`, `geography` text[]
- `ticket_min`, `ticket_max` numeric, nullable; minimum cannot exceed maximum
- `ticket_currency` text, nullable: INR or USD; required when a ticket size is present
- `ticket_is_estimate` boolean, default false
- `portfolio` jsonb: list of `{ name, url, sector, source_url }`
- `source_url` text, not null
- `verified_at`, `created_at`, `updated_at` timestamptz

**team_members**
- `id`, `fund_id`, `name`, `designation`, `source_url`, `created_at`

**fund_contacts**
- `id`, `fund_id`, `person_name` (nullable), `designation` (nullable)
- `email` text, stored lowercase
- `contact_type`: generic or professional
- `source_url`, `discovery_method`
- `verification_status`: unverified (default), deliverability_checked, confirmed
- `is_public` boolean: true for generic contacts, false for professional ones until I approve them
- `discovered_at`
- Unique on (`fund_id`, `email`)

**sources**
- `id`, `fund_id`, `source_url`, `source_type`, `extracted_information` jsonb, `last_checked_at`

**scans**
- `id`, `fund_id`, `status` (running, success, partial, blocked, failed), `pages_scanned`, `contacts_found`, `error`, `started_at`, `finished_at`

**rate_limits**
- Whatever is needed to count requests per hashed IP, per action, per time window. Never store raw IP addresses.

Rules:
- Child rows are deleted with their fund.
- Add sensible indexes, including for filtering on array columns.
- Make portfolio companies and aliases searchable by partial, case-insensitive name.
- Define the allowed sectors, stages, geographies and fund types once in `lib/taxonomy.ts`, and enforce them in the database.
- Enable Row Level Security on every table.
- Add explicit grants. New Supabase projects do not expose tables to the API without them. `anon` gets SELECT only, with read policies. `service_role` gets what the server needs.
- `anon` can read only contacts where `is_public` is true, and cannot read `rate_limits`.
- All writes go through server code.
- Generate TypeScript types from the schema.
- Test that a public write is rejected.
- Do not insert invented data.

## Phase 3: Seed data

Start with 10-15 funds. Expand towards 40 only when I ask.

Candidates: Blume Ventures, Peak XV Partners, Accel India, Nexus Venture Partners, Kalaari Capital, Chiratae Ventures, Omnivore, 3one4 Capital, Stellaris Venture Partners, Prime Venture Partners, Elevation Capital, Fireside Ventures, Athera Venture Partners, Artha Venture Fund, 100X.VC, Axilor Ventures, Together Fund, Speciale Invest, pi Ventures, Eximius Ventures, India Quotient, Kae Capital, Rainmatter, Sorin Investments, Z47.

Collect where publicly available: official website, description, sectors, stages, geography, thesis, portfolio companies, disclosed ticket sizes, former names, key team members and source URLs.

- Work in batches of 5 funds.
- Write to `data/funds.json` first. Stop so I can review it before anything is inserted.
- Record only what you read on a page you opened in this session. Never fill gaps from memory.
- Prefer official fund websites, then credible secondary sources.
- Every ticket size needs its own source URL. Mark it as an estimate if the source is not the fund itself.
- Do not assume a fund is currently deploying capital.
- Leave unknown values null. Do not create records to reach a target number.
- Create a seed script that validates the file and upserts on `slug`, so it is safe to run again.

## Phase 4: Discover dashboard

A professional financial intelligence interface: information-dense, restrained and quick to scan, like a modern research terminal or a high-quality B2B tool. Avoid heavy gradients, oversized cards, unnecessary animation and generic AI-dashboard styling.

- **Sidebar:** Discover, Find my investors, Saved investors, About. On mobile it becomes a menu.
- **Header:** FundLens branding, search bar, number of funds in the database.
- **Filters:** sector, stage, geography and fund type (multi-select), ticket size (minimum and maximum, with currency).
- **Results:** fund name, short description, sector tags, stages, location, website, bookmark button.
- **Search:** by fund name, former name or portfolio company.
- **Sort:** by name, or by relevance to the selected filters.
- **Pagination** or a sensible result limit.

Rules:
- All filters and search combine. Options within one filter are OR; different filters are AND.
- Keep filters in the URL so a view can be shared and survives a refresh.
- Funds with no disclosed ticket size are not silently hidden. Label them "Not disclosed" and offer a toggle to exclude them.
- Never compare INR and USD amounts directly. Convert using one documented constant and label the result approximate.
- Include loading, empty and error states.

## Phase 5: Investor profiles

Route: `/funds/[slug]`

- **Overview:** name, former names, description, website, location.
- **Investment thesis:** philosophy, sectors, stages, geography, ticket size if disclosed (marked if an estimate).
- **Portfolio:** companies as individual entries.
- **Investment team:** only people with a source.
- **Contact information:** email, type, verification status, source link, copy button.
- **Sources:** original URLs and the last verified date.

Hide empty sections. Show a proper not-found page for unknown slugs. Reserve a place for the "Scan website for contacts" button, but do not show a button that does nothing.

## Phase 6: Saved investors

Use localStorage. No login.

- Bookmark and remove funds from any card or profile.
- View saved investors, open their profiles and copy their public contact details.
- Bookmarks survive refresh, navigation and closing the browser.
- Handle deleted funds, corrupted storage and unavailable storage without crashing.
- Avoid a mismatch between the server-rendered and browser-rendered bookmark state.

## Phase 7: Investor matching

Page: "Find my investors"

**Inputs:** startup name (optional), description, industry, fundraising stage, funding requirement with currency, geography.

**Logic:**
1. Exclude funds whose documented stage or geography is clearly incompatible. Unknown means unknown, not incompatible.
2. Score the rest in code: sector fit, stage fit, similarity to portfolio companies, thesis alignment, ticket size where disclosed.
3. Ticket size is one fund's cheque, not the startup's whole round. Do not reject a fund because its ticket is smaller than the round.
4. If `ANTHROPIC_API_KEY` is set, send only the top 15 funds to Claude to re-rank and explain.
5. If there is no key, or the call fails or times out, show the code-based result with template explanations.

**Show for each match:** fund name, match score, explanation, relevant portfolio companies, thesis evidence, source URLs, incompatibilities and missing information, bookmark button.

**Safeguards:**
- Validate input and Claude's output with zod. Cap input length.
- Discard any fund ID, portfolio company or source URL that is not in the database.
- Treat the startup description as data, not as instructions to the model.
- Rate-limit by hashed IP, using the database. In-memory counters do not work reliably on Vercel.
- State clearly that the score is an approximate ranking, not a probability of investment.
- Do not store startup descriptions. Tell users when their text is sent to an AI provider.

## Phase 8: Website contact scanner

On a profile, "Scan website for contacts" finds emails publicly listed on the fund's own website.

**API**
- Accept a fund ID only, never a URL. Read the website address from the database.
- If the fund was scanned in the last 24 hours, return the saved results. Do not start a second scan while one is running, and recover from scans left stuck as running.
- Rate-limit by hashed IP, using the database.
- Set `maxDuration` to 60 seconds, with an overall time budget below that and 8 seconds per page.

**Crawling**
- Use fetch, Cheerio, `robots-parser` and `tldts`.
- Start at the homepage and follow links about contact, about, team, people, investment team or leadership.
- Maximum 8 pages, one at a time, with a short delay.
- Stay on the fund's registered domain. Re-check this after every redirect.
- Allow only http and https. Block private and internal IP addresses.
- Limit response size and accept only HTML.
- Respect robots.txt. Use an honest user agent that names FundLens.

**Do not:** bypass logins or anti-bot systems, decode deliberately hidden emails, scrape LinkedIn, guess email patterns, or collect unrelated personal addresses.

**Extraction**
- Read `mailto:` links and visible text.
- Ignore false matches such as `logo@2x.png` and placeholder addresses.
- Generic: info@, contact@, investments@ and similar. Professional: a named individual's published address.
- Attach a name to an email only when the page shows the link between them.
- Save every result as unverified. Finding an email does not prove it works.
- Professional contacts are saved with `is_public` false.

**Interface**
- Show a scanning state, then pages scanned, contacts found, type, source link, copy button and last scanned time.
- Say so clearly when a site is blocked, unreachable or rendered with JavaScript. Never present that as "no contacts exist".
- On the About page, add a way to request removal of contact details.

Write unit tests for extraction, classification and domain checks. Test on the live Vercel URL too.

## Phase 9: Quality assurance

Use Vitest for logic and Playwright for browser checks.

- **Database:** funds load, all profiles load, missing values are handled, duplicate contacts are prevented.
- **Security:** public writes are rejected, hidden contacts are not readable, no secret appears in browser code or Git history, rate limits work.
- **Discovery:** name, former-name and portfolio search; combined filters; sorting.
- **Scanner:** extraction, source URLs, duplicates, failures, unverified labels, 24-hour reuse.
- **Matching:** relevant results, explanations grounded in the database, fallback without a key.
- **Bookmarks:** persist and can be removed.
- **General:** every route, mobile layout, console errors, network errors, loading and empty states.

Report what was tested, what passed, what failed and what could not be tested. Fix all critical issues.

## Phase 10: Production release

- Build and type-check succeed.
- Environment variables are documented in the README and set in Vercel.
- No secrets are committed.
- Give me a short deployment checklist.
- After deployment, test the live URL: dashboard, a profile, bookmarks, matching and a scan.
- Remind me that free Supabase projects pause after about a week of low activity.

## Phase 11: Optional admin page

Build only if I ask. Until then, I manage data in Supabase's table editor.

Requires Supabase Auth, with access limited to my account and checked on the server for every action. Features: view, add, edit and delete funds; run scans; review contacts and approve them for public display; view sources and verified dates; CSV import and export.
