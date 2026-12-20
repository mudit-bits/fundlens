import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test, type Page } from "@playwright/test";

const KEY = "fundlens:saved:v1";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

/** The visible Save button for a fund, once the browser has read storage. */
async function saveButton(page: Page, name: string) {
  const button = page.getByRole("button", { name: `Save ${name}` });
  await expect(button).toHaveAttribute("data-ready", "true");
  return button;
}

async function savedNames(page: Page) {
  return page.getByTestId("saved-item").getByTestId("saved-name");
}

test("save from Discover and a profile, survive refresh, then remove", async ({ page }, info) => {
  const errors = trackErrors(page);
  await page.goto("/");

  const kalaari = await saveButton(page, "Kalaari Capital");
  await expect(kalaari).toHaveAttribute("aria-pressed", "false");
  await kalaari.click();
  await expect(kalaari).toHaveAttribute("aria-pressed", "true");
  if (!isMobile(page)) await expect(page.getByTestId("saved-count")).toHaveText("1");

  // Saving from a profile
  await page.goto("/funds/nexus-venture-partners");
  const nexus = await saveButton(page, "Nexus Venture Partners");
  await nexus.click();
  await expect(nexus).toHaveAttribute("aria-pressed", "true");
  await expect(nexus).toContainText("Saved");

  // Saved page lists both, newest first; survives a refresh
  await page.goto("/saved");
  await expect(await savedNames(page)).toHaveText(["Nexus Venture Partners", "Kalaari Capital"]);
  await expect(page.getByText("No public contact details yet.").first()).toBeVisible();
  await page.reload();
  await expect(await savedNames(page)).toHaveText(["Nexus Venture Partners", "Kalaari Capital"]);
  if (!isMobile(page)) await expect(page.getByTestId("saved-count")).toHaveText("2");
  await page.screenshot({ path: `test-results/screens/${info.project.name}-saved.png`, fullPage: true });

  // Remove from the Saved page
  await page.getByRole("button", { name: "Remove Kalaari Capital from saved investors" }).click();
  await expect(await savedNames(page)).toHaveText(["Nexus Venture Partners"]);

  // Remove by clicking the button again; state is shared across pages
  await page.goto("/");
  await expect(await saveButton(page, "Kalaari Capital")).toHaveAttribute("aria-pressed", "false");
  const nexusRow = await saveButton(page, "Nexus Venture Partners");
  await expect(nexusRow).toHaveAttribute("aria-pressed", "true");
  await nexusRow.click();
  await expect(nexusRow).toHaveAttribute("aria-pressed", "false");

  await page.goto("/saved");
  await expect(page.getByText("No saved investors yet")).toBeVisible();
  await page.getByRole("link", { name: "Browse funds" }).click();
  await expect(page.getByTestId("fund-total")).toHaveText("20");
  expect(errors).toEqual([]);
});

test("bookmarks survive closing and reopening the browser", async ({ baseURL }, info) => {
  const profileDir = mkdtempSync(join(tmpdir(), "fundlens-profile-"));
  const viewport = info.project.use.viewport ?? { width: 1280, height: 800 };
  try {
    let context = await chromium.launchPersistentContext(profileDir, { viewport, baseURL });
    let page = context.pages()[0] ?? (await context.newPage());
    await page.goto("/");
    await (await saveButton(page, "Omnivore")).click();
    await expect(await saveButton(page, "Omnivore")).toHaveAttribute("aria-pressed", "true");
    await context.close(); // the whole browser closes

    context = await chromium.launchPersistentContext(profileDir, { viewport, baseURL });
    page = context.pages()[0] ?? (await context.newPage());
    const errors = trackErrors(page);
    await page.goto("/saved");
    await expect(await savedNames(page)).toHaveText(["Omnivore"]);
    expect(errors).toEqual([]);
    await context.close();
  } finally {
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("a saved fund that no longer exists is shown, removable, and does not crash", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/saved");
  await page.evaluate((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        v: 1,
        items: [
          { slug: "deleted-test-fund", savedAt: "2026-12-19T10:00:00.000Z" },
          { slug: "kalaari-capital", savedAt: "2026-12-18T10:00:00.000Z" },
        ],
      }),
    );
  }, KEY);
  await page.reload();

  const missing = page.locator("[data-testid=saved-item][data-missing]");
  await expect(missing).toHaveCount(1);
  await expect(missing).toContainText("No longer available");
  await expect(missing).toContainText("deleted-test-fund");
  await expect(await savedNames(page)).toHaveText(["Kalaari Capital"]);

  await page.getByRole("button", { name: "Remove deleted-test-fund from saved investors" }).click();
  await expect(missing).toHaveCount(0);
  await expect(await savedNames(page)).toHaveText(["Kalaari Capital"]);
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).not.toContain("deleted-test-fund");
  expect(errors).toEqual([]);
});

test("corrupted storage is treated as empty and replaced on the next save", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/saved");
  await page.evaluate((key) => localStorage.setItem(key, "{not valid json"), KEY);
  await page.reload();
  await expect(page.getByText("No saved investors yet")).toBeVisible();

  await page.goto("/");
  await (await saveButton(page, "Kalaari Capital")).click();
  const stored = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(JSON.parse(stored ?? "")).toMatchObject({ v: 1, items: [{ slug: "kalaari-capital" }] });
  expect(errors).toEqual([]);
});

test("blocked storage still works for the visit and says so", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage is blocked", "SecurityError");
      },
    });
  });
  const errors = trackErrors(page);
  await page.goto("/");
  const kalaari = await saveButton(page, "Kalaari Capital");
  await kalaari.click();
  await expect(kalaari).toHaveAttribute("aria-pressed", "true");

  // Client-side navigation keeps the in-memory list.
  if (isMobile(page)) await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: /Saved investors/ }).click();
  await expect(page).toHaveURL(/\/saved$/);
  await expect(await savedNames(page)).toHaveText(["Kalaari Capital"]);
  await expect(page.getByText(/does not allow saving data/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("a change in one tab appears in another", async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto("/");
  await second.goto("/saved");
  await expect(second.getByText("No saved investors yet")).toBeVisible();
  await (await saveButton(first, "Kalaari Capital")).click();
  await expect(await savedNames(second)).toHaveText(["Kalaari Capital"]);
});
