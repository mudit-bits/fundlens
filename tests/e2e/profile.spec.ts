import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// Expected content comes from data/funds.json (what was seeded), not from app code.
type SeedFund = {
  slug: string;
  name: string;
  aliases: string[];
  ticket_min: number | null;
  ticket_max: number | null;
  portfolio: { name: string; source_url: string | null }[];
  team_members: { name: string; source_url: string }[];
  sources: { source_url: string }[];
};
const FUNDS: SeedFund[] = JSON.parse(readFileSync("data/funds.json", "utf8")).funds;

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const section = (page: Page, id: string) => page.getByTestId(`section-${id}`);

for (const fund of FUNDS) {
  test(`profile loads: ${fund.slug}`, async ({ page }) => {
    const errors = trackErrors(page);
    const response = await page.goto(`/funds/${fund.slug}`);
    expect(response?.status()).toBe(200);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fund.name);
    await expect(page).toHaveTitle(`${fund.name} · FundLens`);

    // Every fund has a thesis and sources; other sections only when data exists.
    await expect(section(page, "thesis")).toBeVisible();
    await expect(section(page, "sources")).toBeVisible();
    await expect(section(page, "sources").getByRole("heading")).toContainText(String(fund.sources.length));

    const companies = fund.portfolio.filter((p) => p.source_url);
    if (companies.length > 0) {
      await expect(section(page, "portfolio").getByRole("heading")).toContainText(String(companies.length));
      await expect(section(page, "portfolio").getByRole("listitem")).toHaveCount(companies.length);
    } else {
      await expect(section(page, "portfolio")).toHaveCount(0);
    }

    if (fund.team_members.length > 0) {
      await expect(section(page, "team").getByRole("listitem")).toHaveCount(fund.team_members.length);
    } else {
      await expect(section(page, "team")).toHaveCount(0);
    }

    // No contacts have been collected yet (Phase 8), so the section is hidden.
    await expect(section(page, "contacts")).toHaveCount(0);

    const ticket = page.getByTestId("ticket");
    if (fund.ticket_min !== null || fund.ticket_max !== null) await expect(ticket).toBeVisible();
    else await expect(ticket).toHaveCount(0);

    const formerly = page.locator("p", { hasText: /^Formerly / });
    if (fund.aliases.length > 0) await expect(formerly).toContainText(fund.aliases[0]);
    else await expect(formerly).toHaveCount(0);

    // No empty placeholders.
    await expect(page.getByText(/^(undefined|null|NaN)$/)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("screenshots: a full and a sparse profile", async ({ page }, info) => {
  for (const slug of ["kalaari-capital", "100x-vc"]) {
    await page.goto(`/funds/${slug}`);
    await page.getByTestId("section-sources").locator("summary").first().click();
    await page.screenshot({ path: `test-results/screens/${info.project.name}-profile-${slug}.png`, fullPage: true });
  }
});

// With Cache Components the page shell is sent before the fund lookup, so the FIRST
// request for an unknown slug returns HTTP 200 with a noindex tag; Next.js then stores
// the result and later requests return 404 (documented behaviour, measured locally).
// A path that matches no route always returns 404.
for (const [path, statuses, text] of [
  ["/funds/no-such-fund", [200, 404], "Fund not found"],
  ["/funds/BAD_Slug", [200, 404], "Fund not found"],
  ["/funds/kalaari-capital/extra", [404], "Page not found"],
] as const) {
  test(`unknown fund shows not-found: ${path}`, async ({ page }) => {
    const response = await page.goto(path);
    expect(statuses).toContain(response?.status());
    await expect(page.getByText(text, { exact: true })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);
    await page.getByRole("link", { name: /Back to Discover/ }).click();
    await expect(page.getByTestId("fund-total")).toHaveText("20");
  });
}

test("Discover links to profiles and Back keeps the filters", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?sector=deeptech&stage=seed");
  const rows = page.getByTestId((page.viewportSize()?.width ?? 1280) < 768 ? "fund-card" : "fund-row");
  const before = await rows.getByTestId("fund-name").allTextContents();
  await rows.getByRole("link", { name: "Kalaari Capital" }).click();
  await expect(page).toHaveURL(/\/funds\/kalaari-capital$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kalaari Capital");
  await page.goBack();
  await expect(page).toHaveURL(/sector=deeptech&stage=seed/);
  await expect(rows.getByTestId("fund-name")).toHaveText(before);
  expect(errors).toEqual([]);
});
