import { expect, test, type Page } from "@playwright/test";

// Made-up example startups (same as scripts/check-matches.mts).
const STARTUPS = [
  {
    key: "ledgerleaf",
    name: "LedgerLeaf",
    description:
      "LedgerLeaf gives small retailers in tier-2 Indian cities working-capital loans and digital payments, using their UPI sales data to underwrite credit for merchants.",
    sector: "fintech",
    stage: "seed",
    amount: "4",
    currency: "INR",
    geography: "india",
    compatible: 19,
  },
  {
    key: "krishi",
    name: "Krishi Sense",
    description:
      "Krishi Sense sells low-cost soil and weather sensors to smallholder farmers, with an app that recommends irrigation and fertiliser to improve crop yields and farm income.",
    sector: "agritech",
    stage: "pre-seed",
    amount: "0.5",
    currency: "USD",
    geography: "india",
    compatible: 10,
  },
  {
    key: "orbitops",
    name: "OrbitOps",
    description:
      "OrbitOps is AI software for enterprise IT teams: it uses large language models to automate incident response, cloud cost management and developer infrastructure.",
    sector: "saas",
    stage: "series-a",
    amount: "8",
    currency: "USD",
    geography: "us",
    compatible: 2,
  },
] as const;

type Startup = (typeof STARTUPS)[number];

async function fill(page: Page, s: Startup) {
  await page.getByLabel("Startup name").fill(s.name);
  await page.getByLabel("What does your startup do?").fill(s.description);
  await page.getByLabel("Industry").selectOption(s.sector);
  await page.getByLabel("Fundraising stage").selectOption(s.stage);
  await page.getByLabel("Currency").selectOption(s.currency);
  await page.getByLabel("Raising", { exact: true }).fill(s.amount);
  await page.getByLabel("Based in").selectOption(s.geography);
}

const submit = (page: Page) => page.getByRole("button", { name: "Find investors" }).click();

test.beforeEach(async ({ page }) => {
  await page.goto("/match");
  await expect(page.getByRole("heading", { name: "Find my investors" })).toBeVisible();
});

test("shows validation messages and sends nothing for an empty form", async ({ page }, info) => {
  let requests = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/match")) requests++;
  });
  await page.getByLabel("What does your startup do?").fill("Too short");
  await submit(page);
  await expect(page.getByText("Describe your startup in at least 30 characters.")).toBeVisible();
  await expect(page.getByText("Choose an industry.")).toBeVisible();
  await expect(page.getByText("Choose a fundraising stage.")).toBeVisible();
  await expect(page.getByText("Enter the amount you are raising.")).toBeVisible();
  await expect(page.getByLabel("Industry")).toHaveAttribute("aria-invalid", "true");
  expect(requests).toBe(0);
  await expect(page.getByTestId("privacy-notice")).toContainText("not stored");
  await expect(page.getByTestId("privacy-notice")).toContainText("not sent to any AI provider");
  await page.screenshot({ path: `test-results/screens/${info.project.name}-7-validation.png`, fullPage: true });
});

for (const s of STARTUPS) {
  test(`finds investors for ${s.name}`, async ({ page }, info) => {
    await fill(page, s);
    await submit(page);

    await expect(page.getByTestId("match-mode")).toHaveText("Rule-based");
    await expect(page.getByTestId("score-disclaimer")).toContainText("not a probability of investment");
    await expect(page.getByTestId("match-count")).toContainText(`${s.compatible} of 20 funds are compatible`);
    const cards = page.getByTestId("match-card");
    await expect(cards).toHaveCount(Math.min(15, s.compatible));

    const first = cards.first();
    const slug = await first.getAttribute("data-slug");
    await expect(first.getByTestId("match-name")).toHaveAttribute("href", `/funds/${slug}`);
    const score = Number(await first.getByTestId("match-score").getAttribute("data-score"));
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(100);
    await expect(first.getByTestId("match-summary")).not.toBeEmpty();
    await expect(first.getByTestId("match-sources").getByRole("link").first()).toHaveAttribute("href", /^https?:\/\//);

    // Scores never increase down the list.
    const scores = await cards.getByTestId("match-score").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-score"))));
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);

    const excluded = page.getByTestId("excluded");
    if (s.compatible < 20) {
      await excluded.locator("summary").click();
      await expect(page.getByTestId("excluded-fund")).toHaveCount(20 - s.compatible);
    }
    await page.screenshot({ path: `test-results/screens/${info.project.name}-7-${s.key}.png`, fullPage: true });
  });
}

test("geography excludes India-only funds for a US startup", async ({ page }) => {
  await fill(page, STARTUPS[2]);
  await submit(page);
  await expect(page.getByTestId("match-card")).toHaveCount(2);
  await expect(page.locator('[data-testid="match-card"][data-slug="nexus-venture-partners"]')).toBeVisible();
  await expect(page.locator('[data-testid="match-card"][data-slug="peak-xv-partners"]')).toBeVisible();
  await page.getByTestId("excluded").locator("summary").click();
  await expect(page.locator('[data-testid="excluded-fund"][data-slug="kalaari-capital"]')).toContainText("Invests only in India; you selected United States.");
});

test("a match can be bookmarked from the results", async ({ page }) => {
  await fill(page, STARTUPS[0]);
  await submit(page);
  const first = page.getByTestId("match-card").first();
  const slug = await first.getAttribute("data-slug");
  const button = first.getByRole("button", { name: /^Save / });
  await expect(button).toHaveAttribute("data-ready", "true");
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const stored = await page.evaluate(() => localStorage.getItem("fundlens:saved:v1"));
  expect(JSON.parse(stored ?? "{}").items.map((i: { slug: string }) => i.slug)).toEqual([slug]);
});

test("shows a loading state while searching", async ({ page }) => {
  await page.route("**/api/match", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await fill(page, STARTUPS[0]);
  await submit(page);
  await expect(page.getByTestId("match-loading")).toBeVisible();
  await expect(page.getByRole("button", { name: "Finding investors…" })).toBeDisabled();
  await expect(page.getByTestId("match-card").first()).toBeVisible();
});

test("shows the over-limit message", async ({ page }, info) => {
  await page.route("**/api/match", (route) =>
    route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ error: "You have reached the limit of 10 searches. Try again in 7 minutes.", retryAfterSeconds: 400 }),
    }),
  );
  await fill(page, STARTUPS[0]);
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "Could not find matches" })).toContainText("Try again in 7 minutes.");
  await page.screenshot({ path: `test-results/screens/${info.project.name}-7-rate-limit.png`, fullPage: true });
});

test("shows an error state when the server or network fails", async ({ page }) => {
  await page.route("**/api/match", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Matching is temporarily unavailable. Please try again later." }) }),
  );
  await fill(page, STARTUPS[0]);
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "Could not find matches" })).toContainText("temporarily unavailable");

  await page.unroute("**/api/match");
  await page.route("**/api/match", (route) => route.abort());
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "Could not find matches" })).toContainText("Could not reach the server");
});

test("shows an empty state when no fund is compatible", async ({ page }) => {
  await page.route("**/api/match", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, matches: [], compatibleCount: 0 } });
  });
  await fill(page, STARTUPS[2]);
  await submit(page);
  await expect(page.getByText("No compatible funds")).toBeVisible();
});

test("labels Claude's ranking and explanations", async ({ page }) => {
  // The server has no API key in tests, so mark a real response as AI-ranked to check the labels.
  await page.route("**/api/match", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.mode = "ai";
    body.matches[0].summaryBy = "ai";
    body.matches[0].aiNotes = ["Sector focus is broad."];
    await route.fulfill({ response, json: body });
  });
  await fill(page, STARTUPS[0]);
  await submit(page);
  await expect(page.getByTestId("match-mode")).toHaveText("AI-ranked (Claude)");
  await expect(page.getByTestId("score-disclaimer")).toContainText("Claude chose the order");
  const first = page.getByTestId("match-card").first();
  await expect(first.getByText("Claude's explanation")).toBeVisible();
  await expect(first.getByTestId("ai-concern")).toHaveText("Claude: Sector focus is broad.");
});
