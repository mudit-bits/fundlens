import { expect, test } from "@playwright/test";

// Phase 9: every route loads without console or page errors.
const ROUTES = ["/", "/?q=zzzz-no-such-fund", "/funds/kalaari-capital", "/funds/100x-vc", "/funds/no-such-fund", "/match", "/saved", "/about"];

for (const route of ROUTES) {
  test(`no console errors: ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main")).toBeVisible();
    // A missing fund answers 404, which the browser logs; nothing else may.
    const real = errors.filter((e) => !(route === "/funds/no-such-fund" && /404/.test(e)));
    expect(real).toEqual([]);
  });
}

test("a search with no results shows an empty state", async ({ page }) => {
  await page.goto("/?q=zzzz-no-such-fund");
  await expect(page.getByText(/no funds match/i)).toBeVisible();
});

test("the page has no horizontal scroll on a phone", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "mobile only");
  for (const route of ["/", "/funds/kalaari-capital", "/match", "/saved", "/about"]) {
    await page.goto(route);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, route).toBeLessThanOrEqual(0);
  }
});
