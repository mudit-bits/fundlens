import { expect, test, type Page } from "@playwright/test";

// Runs against the live Supabase data seeded from data/funds.json (20 funds).

function isMobile(page: Page) {
  return (page.viewportSize()?.width ?? 1280) < 768;
}

/** The visible result items: table rows on desktop, cards on mobile. */
function results(page: Page) {
  return page.getByTestId(isMobile(page) ? "fund-card" : "fund-row");
}

function fundNames(page: Page) {
  return results(page).getByTestId("fund-name");
}

async function expectNoConsoleErrors(page: Page, run: () => Promise<void>) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  await run();
  expect(errors).toEqual([]);
}

/** Opens the place where filters live: a popover on desktop, the panel on mobile. */
async function openFilter(page: Page, label: "Sector" | "Stage" | "Ticket size") {
  if (isMobile(page)) {
    const panel = page.getByRole("dialog", { name: "Filters" });
    if (!(await panel.isVisible())) await page.getByRole("button", { name: /^Filters/ }).click();
    return panel;
  }
  await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
  return page.getByRole("dialog");
}

async function closeFilter(page: Page) {
  if (isMobile(page)) await page.getByRole("button", { name: /^Show \d+ funds?$/ }).click();
  else await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("lists all funds A–Z with the count in the header", async ({ page }, info) => {
  await expectNoConsoleErrors(page, async () => {
    await page.goto("/");
    await expect(page.getByTestId("fund-total")).toHaveText("20");
    await expect(fundNames(page)).toHaveCount(20);
    await expect(fundNames(page).first()).toHaveText("100X.VC");
    await expect(fundNames(page).last()).toHaveText("Together Fund");
    await expect(page.getByTestId("result-summary")).toContainText("Showing 1–20 of 20 funds · sorted by name");
    await expect(results(page).getByText("Not disclosed").first()).toBeVisible();
    await page.screenshot({ path: `test-results/screens/${info.project.name}-1-all.png`, fullPage: true });
  });
});

test("search finds funds by name, former name and portfolio company", async ({ page }, info) => {
  await expectNoConsoleErrors(page, async () => {
    await page.goto("/");
    const search = page.getByRole("searchbox", { name: /Search funds/ });

    await search.fill("kalaari");
    await expect(page).toHaveURL(/\?q=kalaari$/);
    await expect(fundNames(page)).toHaveText(["Kalaari Capital"]);

    await search.fill("SEQUOIA");
    await expect(page).toHaveURL(/q=SEQUOIA/);
    await expect(fundNames(page)).toHaveText(["Peak XV Partners"]);
    await expect(results(page).getByText(/^Formerly Sequoia/).first()).toBeVisible();

    await search.fill("saif");
    await expect(fundNames(page)).toHaveText(["Elevation Capital"]);

    await search.fill("razorp");
    await expect(fundNames(page)).toHaveText(["Peak XV Partners"]);
    await expect(results(page).getByText("Portfolio: Razorpay").first()).toBeVisible();
    await page.screenshot({ path: `test-results/screens/${info.project.name}-2-search.png`, fullPage: true });

    await search.fill("zzzz-no-such-fund");
    await expect(page.getByText("No funds match")).toBeVisible();
    await page.getByRole("link", { name: "Clear search and filters" }).click();
    await expect(page).toHaveURL(/localhost:3123\/$/);
    await expect(fundNames(page)).toHaveCount(20);
    await expect(search).toHaveValue("");
  });
});

test("several filters combine, survive a reload and clear", async ({ page }, info) => {
  await expectNoConsoleErrors(page, async () => {
    await page.goto("/");

    let panel = await openFilter(page, "Sector");
    await panel.getByRole("checkbox", { name: "Deep tech" }).click();
    await expect(page).toHaveURL(/sector=deeptech/);
    if (!isMobile(page)) await closeFilter(page);

    panel = await openFilter(page, "Stage");
    await panel.getByRole("checkbox", { name: "Seed", exact: true }).click();
    await expect(page).toHaveURL(/stage=seed/);
    if (!isMobile(page)) await closeFilter(page);

    panel = await openFilter(page, "Ticket size");
    await panel.getByRole("radio", { name: "USD" }).click();
    await panel.getByRole("textbox", { name: "Minimum ticket" }).fill("2");
    await panel.getByRole("button", { name: "Apply" }).click();
    await expect(page).toHaveURL(/tmin=2000000&cur=USD/);

    // Undisclosed tickets are listed (and labelled) until hidden.
    if (!isMobile(page)) await closeFilter(page);
    await expect(results(page).getByText("Not disclosed").first()).toBeVisible();
    const withUndisclosed = await fundNames(page).count();

    if (isMobile(page)) panel = await openFilter(page, "Sector");
    await (isMobile(page) ? panel : page).getByRole("checkbox", { name: "Hide undisclosed tickets" }).click();
    await expect(page).toHaveURL(/disclosed=1/);
    if (isMobile(page)) await closeFilter(page);

    const expected = ["Athera Venture Partners", "Kalaari Capital", "Nexus Venture Partners", "pi Ventures"];
    await expect(fundNames(page)).toHaveText(expected);
    expect(withUndisclosed).toBeGreaterThan(expected.length);
    await expect(results(page).getByText("Not disclosed")).toHaveCount(0);
    // INR funds show an approximate USD conversion.
    await expect(results(page).getByText("≈ $433K – $2.7M").first()).toBeVisible();
    await expect(page.getByText(/compared at ₹92.3659 per US\$/)).toBeVisible();
    await page.screenshot({ path: `test-results/screens/${info.project.name}-3-filters.png`, fullPage: true });

    // The whole view is in the URL.
    await page.reload();
    await expect(fundNames(page)).toHaveText(expected);
    const chips = page.getByRole("list", { name: "Active filters" });
    await expect(chips.getByRole("link", { name: "Remove Deep tech" })).toBeVisible();

    // Removing one chip widens the results (Seed alone, still ≥ $2M, disclosed).
    await chips.getByRole("link", { name: "Remove Deep tech" }).click();
    await expect(page).not.toHaveURL(/sector=/);
    await expect(fundNames(page)).toHaveText([...expected.slice(0, 3), "pi Ventures", "Prime Venture Partners"]);

    await chips.getByRole("link", { name: "Clear all" }).click();
    await expect(fundNames(page)).toHaveCount(20);
  });
});

test("sort switches between relevance and name", async ({ page }) => {
  await expectNoConsoleErrors(page, async () => {
    // Nexus is the only fund stating both pre-seed and Series B.
    await page.goto("/?stage=pre-seed,series-b");
    await expect(page.getByTestId("result-summary")).toContainText("sorted by relevance");
    const byRelevance = await fundNames(page).allTextContents();
    expect(byRelevance[0]).toBe("Nexus Venture Partners");

    await page.getByRole("combobox", { name: "Sort results" }).selectOption("name");
    await expect(page).toHaveURL(/sort=name/);
    await expect(page.getByTestId("result-summary")).toContainText("sorted by name");
    const byName = await fundNames(page).allTextContents();
    expect(byName).toEqual([...byRelevance].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));
    expect(byName).not.toEqual(byRelevance);
  });
});

test("reports funds hidden only because data is missing", async ({ page }) => {
  await page.goto("/?sector=fintech");
  // 100X.VC, Blume, Peak XV and Prime do not state sectors.
  await expect(page.getByTestId("missing-note")).toContainText("4 funds are not shown");
});

test("navigation: sidebar on desktop, menu on mobile", async ({ page }, info) => {
  await page.goto("/");
  if (isMobile(page)) {
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await page.getByRole("button", { name: "Open menu" }).click();
  }
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Discover" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByText("Saved investors")).toBeVisible();
  // Every page in the sidebar is built and is a link.
  await expect(nav.getByRole("link")).toHaveText(["Discover", "Find my investors", "Saved investors", "About"]);
  await expect(nav.getByRole("link", { name: "Find my investors" })).toHaveAttribute("href", "/match");
  await expect(nav.getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
  await page.screenshot({ path: `test-results/screens/${info.project.name}-4-nav.png` });
  if (isMobile(page)) {
    await nav.getByRole("link", { name: "Discover" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});
