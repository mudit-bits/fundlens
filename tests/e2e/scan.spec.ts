import { expect, test, type Page } from "@playwright/test";
import type { ScanView } from "../../lib/scanner/view";

// These tests replace /api/scan with fixed answers, so no real website is scanned.
const FUND = "/funds/kalaari-capital";

function view(overrides: Partial<ScanView>): ScanView {
  return {
    status: "success",
    reason: null,
    message: "Found 2 email addresses on 8 pages of the fund's website.",
    pagesScanned: 8,
    contactsFound: 3,
    contacts: [
      { email: "info@kalaari.com", contactType: "generic", personName: null, sourceUrl: "https://kalaari.com/contact-us" },
      { email: "investments@kalaari.com", contactType: "generic", personName: null, sourceUrl: "https://kalaari.com/contact-us" },
    ],
    heldForReview: 1,
    scannedAt: "2026-12-20T15:02:09.120Z",
    cached: false,
    ...overrides,
  };
}

async function answerScan(page: Page, status: number, body: unknown, delayMs = 0) {
  const requests: unknown[] = [];
  await page.route("**/api/scan", async (route) => {
    requests.push(route.request().postDataJSON());
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  return () => requests;
}

test("scan shows a scanning state, then the contacts with type, source, copy and time", async ({ page }, info) => {
  const sent = await answerScan(page, 200, view({}), 800);
  await page.goto(FUND);
  const panel = page.getByTestId("website-scan");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Scan website for contacts" }).click();
  await expect(panel.getByTestId("scan-scanning")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Scanning…" })).toBeDisabled();

  const result = panel.getByTestId("scan-result");
  await expect(result).toHaveAttribute("data-status", "success");
  expect(sent()).toEqual([{ slug: "kalaari-capital" }]); // only the fund, never a URL
  await expect(result.getByTestId("scan-meta")).toContainText("8 pages scanned");
  await expect(result.getByTestId("scan-meta")).toContainText("20 Dec 2026, 20:32 IST");
  const rows = result.getByTestId("scan-contacts").getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("info@kalaari.com");
  await expect(rows.first()).toContainText("General inbox");
  await expect(rows.first()).toContainText("Unverified");
  await expect(rows.first().getByRole("link", { name: /source/ })).toHaveAttribute("href", "https://kalaari.com/contact-us");
  await expect(rows.first().getByRole("button", { name: "Copy info@kalaari.com" })).toBeVisible();
  await expect(result.getByTestId("scan-held")).toHaveText("1 named person's address is held for review and not shown.");
  await page.screenshot({ path: `test-results/screens/${info.project.name}-scan-result.png`, fullPage: true });
});

test("a blocked or JavaScript site is never shown as having no contacts", async ({ page }) => {
  await answerScan(
    page,
    200,
    view({
      status: "failed",
      reason: "javascript",
      message:
        "The website builds its pages with JavaScript, which our scanner does not run, so we could not read it. This does not mean the fund has no public contacts.",
      pagesScanned: 1,
      contactsFound: 0,
      contacts: [],
      heldForReview: 0,
    }),
  );
  await page.goto(FUND);
  const panel = page.getByTestId("website-scan");
  await panel.getByRole("button", { name: "Scan website for contacts" }).click();
  const result = panel.getByTestId("scan-result");
  await expect(result).toHaveAttribute("data-status", "failed");
  await expect(result.getByTestId("scan-message")).toContainText("does not mean the fund has no public contacts");
  await expect(result.getByTestId("scan-contacts")).toHaveCount(0);
});

test("errors such as the rate limit are shown, and the button can be used again", async ({ page }) => {
  await answerScan(page, 429, { error: "You have reached the limit of 5 scans. Try again in 12 minutes." });
  await page.goto(FUND);
  const panel = page.getByTestId("website-scan");
  await panel.getByRole("button", { name: "Scan website for contacts" }).click();
  await expect(panel.getByTestId("scan-error")).toHaveText("You have reached the limit of 5 scans. Try again in 12 minutes.");
  await expect(panel.getByRole("button", { name: "Scan website for contacts" })).toBeEnabled();
});

test("the About page explains the scanner and how to request removal", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1, name: "About FundLens" })).toBeVisible();
  await expect(page.getByText("respects robots.txt")).toBeVisible();
  const removal = page.getByTestId("removal");
  await expect(removal.getByRole("heading", { name: "Request removal of contact details" })).toBeVisible();
  // The address comes from REMOVAL_REQUEST_EMAIL; the tests set it to a placeholder.
  await expect(removal.getByRole("link", { name: "removals@fundlens.test" })).toHaveAttribute("href", /^mailto:removals@fundlens\.test\?subject=/);
});
