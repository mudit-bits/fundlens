# Phase 3 research notes: funds 1–20

Researched on 2026-12-20. Every value in `data/funds.json` comes from a page opened in this session; the exact wording behind it is in each fund’s `sources` list. `null` means the pages read did not state it. Nothing is in Supabase yet.

## How the pages were read

- Most sites were downloaded directly and their text read.
- Pages rendered with JavaScript (Accel, Blume sub-pages, Prime, 100X.VC) were read by a page-reading agent. Its key quotes were then checked against the raw HTML or confirmed by a second, independent reader.
- Omnivore’s text was read from the site’s own public content feed, which is what its pages load.
- No login, bot check or paywall was bypassed. Blume’s home page returned a bot check (403) and was skipped.
- Secondary sources were used only for: Artha India Ventures (all facts), Elevation Capital’s former name (TechCrunch).
- Sectors, stages, geography and fund type use the **draft** Phase 2 lists. Each fund’s own wording is kept in `sources`.
- Portfolios are capped at 30 companies and marked `portfolio_is_partial: true`.

## Summary

| Fund | Other names | Stages | Ticket | Portfolio | Team |
|---|---|---|---|---|---|
| 100X.VC | — | pre-seed, seed | — | 0 | 2 |
| 3one4 Capital | — | seed, series-a | — | 30 | 4 |
| Accel India | — | pre-seed, seed, series-a | — | 1 | 9 |
| Artha India Ventures | Artha Venture Fund | seed | ₹4 crore (estimate) | 6 | 1 |
| Athera Venture Partners | Inventus Capital India, Inventus India | seed, series-a | ₹4 crore – ₹25 crore | 30 | 4 |
| Axilor Ventures | — | seed | $500k – $750k | 9 | 5 |
| Blume Ventures | — | seed, series-a | — | 30 | 3 |
| Chiratae Ventures | IDG Ventures India | not stated | — | 30 | 5 |
| Elevation Capital | SAIF Partners | seed, series-a, growth | — | 30 | 6 |
| Eximius Ventures | — | pre-seed | — | 30 | 2 |
| Fireside Ventures | — | not stated | — | 30 | 5 |
| Kalaari Capital | — | pre-seed, seed, series-a | ₹4 crore – ₹40 crore | 30 | 6 |
| Nexus Venture Partners | — | pre-seed, seed, series-a, series-b | $1M – $25M | 21 | 13 |
| Omnivore | — | not stated | — | 26 | 6 |
| Peak XV Partners | Sequoia Capital India, Sequoia India/SEA | seed, series-a, series-b, growth | — | 16 | 7 |
| pi Ventures | — | seed, series-a | $250k – $3M | 8 | 2 |
| Prime Venture Partners | AngelPrime | seed, series-a | $1M – $4M | 30 | 4 |
| Speciale Invest | — | pre-seed, seed | $1M | 2 | 5 |
| Stellaris Venture Partners | — | pre-seed, seed, series-a | — | 30 | 12 |
| Together Fund | — | seed | — | 13 | 4 |

## Could not verify (needs your review)

- **Artha India Ventures:** the official site (artha.group) shows no readable text, and its script contains placeholder sample data, so nothing was taken from it. The whole record comes from two news reports and is marked as an estimate.
- **Accel India:** “Accel India” is not a brand on accel.com; its India funds are “Accel India VI/VIII/9 L.P.”. Only Zetwerk could be confirmed as an India investment, and sectors are Accel’s firm-wide focus areas.
- **Blume Ventures:** the home page is behind a bot check. No sector focus or cheque size was found.
- **100X.VC:** no portfolio names, sectors, cheque size or address were found. Portfolio is empty.
- **Speciale Invest and pi Ventures:** the portfolio pages show logos only, so only companies named in the text are recorded.
- **Stages not stated:** Chiratae, Fireside, Omnivore.
- **Sectors not stated:** Peak XV, Blume, 100X.VC. Prime describes itself as “Sector Agnostic”.
- **Office location not found:** 3one4, Axilor, pi Ventures, Artha, 100X.VC.
- **Former names:** none found for the other funds. The absence was not confirmed against secondary sources.

## Judgement calls, per fund

### 100X.VC

- 100x.vc renders with JavaScript; it was read by a page-reading agent and the key quotes (description, geography, both partners and titles) were confirmed in the raw page HTML.
- Stages pre-seed and seed are inferred from ‘first institutional cheque’ and ‘idea, MVP, or very early revenue stage’ (judgement call).
- No sectors, cheque size, office address or portfolio company names were found on the pages read; the site shows only ‘180 Companies’. Portfolio is an empty list.
- fund_type micro-vc is a judgement call; the site says ‘early-stage venture fund’.

### 3one4 Capital

- ‘Early-stage’ was mapped to seed and series-a; most portfolio entry stages shown are Seed, with some Series A and a few Series B (judgement call).
- Nruthya Madappa is shown as ‘Director’ in the home-page carousel but ‘Partner’ on the team page; the team page title was used.
- Office location was not found on the pages read (the contact page shows only a form), so location is null.
- No ticket size was found.
- Portfolio website links are not shown on the cards, so url is null.

### Accel India

- accel.com renders with JavaScript, so it was read by a page-reading agent; a second, independent agent confirmed every quote used here word for word. The site says its figures are ‘as of October 2026’.
- Accel does not use ‘Accel India’ as a brand on its site; its India funds are named ‘Accel India VI/VIII/9 L.P.’. The record name follows the spec’s candidate list — please confirm.
- Sectors are Accel’s firm-wide ‘largest focus areas’, not India-specific.
- Stages come from the India statements (seed and early stage; 95% Seed or Series A; Atoms is pre-seed and seed).
- No fund cheque size is stated. Accel Atoms offers ‘up to $1 million’, but that is a program, so it was not used as the ticket size.
- Only Zetwerk is recorded: the companies page has no region labels, so other companies could not be confirmed as India investments from Accel’s own text.
- Team members are the nine people ‘Based in: Bangalore’; titles are not shown, so designation is null.

### Artha India Ventures

- SECONDARY SOURCES ONLY. The official site artha.group renders with JavaScript and showed no text to page readers. Its script bundle contains fund details but also placeholder sample data (e.g. a team list with empty profile links), so nothing was taken from it.
- All facts come from two independent news reports (Business Standard and Entrepreneur India) that agree; ticket_is_estimate is true because the source is not the fund itself.
- Ticket is the ₹4 crore initial cheque for Fund II (min = max = 40,000,000 INR); follow-ons of ₹8–16 crore are kept in sources.
- geography india is inferred from the firm’s name and the articles’ India context (judgement call).
- The website URL is where artha.vc, artha.fund and artha.ventures all redirect.
- Office location was not confirmed, so it is null. fund_type micro-vc follows the articles’ ‘micro VC fund’.

### Athera Venture Partners

- Ticket is the stated initial cheque ₹4 crore–₹25 crore (40,000,000–250,000,000 INR); up to ₹50 crore total including follow-ons is kept in sources.
- Former names Inventus India / Inventus Capital India come from the fund’s own About page.
- The check size and geography values were missing from the plain-text extraction and were read from the raw page HTML instead.
- ‘India-origin companies targeting global markets’ was mapped to india only.

### Axilor Ventures

- The home page contains leftover template text (a restaurant menu); it was ignored.
- Team titles are not shown; ‘Founder’ is the group heading on the People page, and ‘Chairman’ comes from S Gopalakrishnan’s bio. The investment team (no titles shown) was not recorded.
- geography india is inferred from ‘the seed stage startup ecosystem in India’ in a founder testimonial; the site does not state an investment geography.
- Office address was not found in the page text, so location is null.
- Sector mapping: Supply Chain→logistics, Enterprise SaaS→saas and enterprise, Healthcare→healthtech, Agriculture→agritech.

### Blume Ventures

- Home page blume.vc returns 403 (bot check) to automated readers; it was not bypassed. Sub-pages /about, /work-with-us, /team and /startups were read through a page-reading agent, and the key quotes were then re-checked against the raw HTML of /about and /work-with-us.
- Sectors are not stated as a focus anywhere read, so left null (the portfolio page has sector headings only).
- ‘Very early stage … through the first point of scale’ was mapped to seed and series-a (judgement call). The growth team supports existing portfolio companies, so growth was not added.
- Titles: ‘Co-founder’ comes from ‘Karthik Reddy and Sanjay Nath founded Blume Ventures’; ‘Partner’ from ‘our partners Karthik Reddy and Ashish Fafadia’. The team page shows no titles.
- Portfolio sector values are Blume’s own headings.
- No ticket size was found on the pages read.

### Chiratae Ventures

- Stages are not stated in words on the pages read, so left null. Chiratae Sonic is a seed program, and a ‘Chiratae Growth Fund I’ is listed among its funds, which suggests seed and growth, but this was not recorded as a stage list.
- The Sonic seed amount on the home page is garbled (‘less than or equal to $ 500,00 up to $ 2 million’), so no ticket size was recorded.
- ‘Commerce 2.0’ and ‘B2B’ have no matching FundLens sector, so they were not mapped.
- Portfolio website links come from each company card; some cards have none (null). Some portfolio companies are outside India (e.g. Poland, US).
- Team names are written in normal case; the site shows some in capitals.
- Former name IDG Ventures India comes from the fund’s own 2018 press release on chiratae.com.

### Elevation Capital

- Stages seed, series-a and growth come from the ‘Investing Stage’ shown on portfolio cards (Seed 53, Series A 40, Growth 18) plus ‘starts from Day One’ (judgement call).
- Sector mapping: Consumer Brands→d2c, Enterprise AI→enterprise and ai, Frontier Tech→deeptech, Healthcare→healthtech.
- Former name SAIF Partners comes from TechCrunch (secondary source), not the fund’s own site.
- Partners with operating roles (CFO, General Counsel, Corporate Development) were left out.
- No ticket size was found.

### Eximius Ventures

- No cheque size is stated on the pages read. News headlines on the About page mention a $10M Fund I and a $30M Fund II, which are fund sizes, not cheques.
- Sector mapping: FinAI→fintech and ai, Enterprise AI→enterprise and ai, Consumer AI→consumer and ai.
- Preeti Nellore Sampat’s title is read as ‘Partner’; the next line on the page (‘IR - Capital Formation’) may be part of her title or another person’s — please check.
- fund_type micro-vc is a judgement call based on fund sizes in headlines.

### Fireside Ventures

- Stages are not stated (‘built to support founders across stages’), so left null.
- Sectors are consumer and d2c only, from ‘Building iconic consumer brands’; the portfolio filters are consumer categories (beauty, food, health, home, lifestyle).
- The pitch page text did not load in a plain download; nothing was recorded from it.
- No ticket size was found.

### Kalaari Capital

- Ticket range is the fund’s stated AVERAGE first cheque (INR 4 crore to 40 crore), stored as 40,000,000 to 400,000,000 INR.
- Geography india is inferred from ‘Championing India’s Alpha’ and the Indian AIF registration; the site does not list investment geographies.
- Enterprise AI was mapped to both enterprise and ai.
- Only partners and venture partners are recorded; VPs, associates, services staff and the board are left out.
- Two portfolio cards did not parse cleanly and were skipped instead of guessed.

### Nexus Venture Partners

- Ticket size $1M-$25M is stated by the fund itself, so ticket_is_estimate is false.
- Geography india and us is inferred from office locations and the portfolio location filters (U.S., India); the site does not state an investment geography in words.
- Team page lists the Investments team without titles, so designation is null.
- Portfolio sector values are the site’s own labels, not the FundLens taxonomy.
- Software was mapped to saas (judgement call); the portfolio also uses Consumer, Enterprise and Fintech labels, which were not added to sectors.

### Omnivore

- omnivore.vc renders with JavaScript and shows no text to page readers. Its content was read from the site’s own public content feed (/api/home-page, /api/teams-page, /api/portfolio-page), which is what the browser loads. No login or bot check was involved.
- Stages are not stated in the content read, so left null.
- ‘Bharat, the Global South’ was mapped to india only; Global South has no FundLens geography.
- The portfolio page groups companies under themes, but the feed order makes the company-to-theme link uncertain, so portfolio sector is null.
- Sector mapping (agritech, deeptech, fintech, consumer) is from the fund’s own sentence; ‘value chains’ was not mapped.

### Peak XV Partners

- Sectors are not stated on the site, so left null.
- 'Venture' in 'Seed. Venture. Growth.' was mapped to series-a and series-b (judgement call).
- 'APAC' was mapped to south-east-asia; 'other global innovation hubs' was not mapped to global.
- Hightouch and Zomato names come from the company page URLs; the card text shows only a description.
- No ticket size is published on the site.

### pi Ventures

- ‘Early-stage’ was mapped to seed and series-a; a $250k–$3m cheque fits that range (judgement call).
- Sector mapping: deeptech, ai, climate (Energy filter), healthtech (Life Sciences filter).
- The portfolio page shows logos only; recorded names come from the home page’s featured list and founder testimonials.
- Office address was not found in the page text, so location is null.

### Prime Venture Partners

- primevp.in was read by a page-reading agent; the key quotes (ticket, stages, former name, description, titles, portfolio names) were then confirmed in the raw page HTML.
- The fund describes itself as ‘Sector Agnostic’, so sectors is null rather than a narrow list; the portfolio filter tabs are Fintech, AI + SaaS, Education, Gaming.
- ‘Seed, Pre-Series A, Series A’ was mapped to seed and series-a. The site also says it has invested at the idea stage, which was not mapped to pre-seed.
- Ticket size is the stated first cheque ($1M–$4M); lifetime allocation per company is $8M–$10M (kept in sources).
- The Bengaluru address appears under ‘Priven Advisors, LLP’ on the contact page; it was taken as Prime’s office (judgement call).
- ‘Quizizz is now Wayground’ — recorded under the current name Wayground.

### Speciale Invest

- The domain specialeinvest.com was found through a web search (my first guess, speciale.in, did not resolve) and confirmed by the site itself.
- Ticket is the stated ‘sweet spot ~$1M’, recorded as min = max = 1,000,000 USD.
- The portfolio page shows companies as images only, with no names in the text; only two companies named in the fund’s own blog post titles are recorded.
- Sector mapping: deeptech, ai (‘AI Led Software’), climate (‘Novel Energy & Planetary Health’). Longevity/synthetic biology and space were kept under deeptech.
- geography india is inferred from the Chennai and Bengaluru offices and blog focus; not stated as a policy.

### Stellaris Venture Partners

- Stages: ‘ideating or nearing your first revenue milestone’ and ‘60% idea stage investments’ were mapped to pre-seed and seed; Series A was added because several portfolio cards show Series A as entry stage (judgement call).
- Theme mapping: Software→saas, Brands→d2c, Sustainability→climate, Healthcare→healthtech, Consumer Tech→consumer. ‘Commerce’ was not mapped.
- Location ‘Bengaluru’ comes from ‘our journey started … in a Bengaluru basement’; no office address was found on the pages read.
- The team page shows people tagged ‘Investor’ without titles, so designation is null.
- No ticket size was found.

### Together Fund

- Stages: 11 of 13 featured companies were backed at Seed, so only seed is recorded (one Series A and one Series B exist; judgement call).
- Geography india and us comes from ‘US-India corridor’.
- Sectors: ai, plus healthtech from the ‘Healthcare’ category on portfolio cards.
- No ticket size or office address was found on the pages read. The ‘$200M+’ figure on the About page has no label in the extracted text, so it was not used.

