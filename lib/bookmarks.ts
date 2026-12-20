/**
 * Saved investors, stored in the browser's localStorage (no login).
 * Pure functions only, so they can be unit-tested.
 *
 * Stored value: {"v":1,"items":[{"slug":"kalaari-capital","savedAt":"2026-12-20T10:00:00.000Z"}]}
 * Anything unreadable is treated as an empty list, never as an error.
 */
import { SLUG_PATTERN } from "./profile.ts";

export const STORAGE_KEY = "fundlens:saved:v1";
export const MAX_SAVED = 500;

export type SavedEntry = { slug: string; savedAt: string };

/** Reads the stored text. Invalid entries are dropped, duplicates keep the first. */
export function parseSaved(raw: string | null): SavedEntry[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!data || typeof data !== "object" || (data as { v?: unknown }).v !== 1) return [];
  const items = (data as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];

  const seen = new Set<string>();
  const result: SavedEntry[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const { slug, savedAt } = item as { slug?: unknown; savedAt?: unknown };
    if (typeof slug !== "string" || !SLUG_PATTERN.test(slug) || seen.has(slug)) continue;
    if (typeof savedAt !== "string" || Number.isNaN(Date.parse(savedAt))) continue;
    seen.add(slug);
    result.push({ slug, savedAt });
    if (result.length >= MAX_SAVED) break;
  }
  return result;
}

export function serializeSaved(items: SavedEntry[]): string {
  return JSON.stringify({ v: 1, items });
}

/** Newest first. Saving an already saved fund changes nothing. */
export function addSaved(items: SavedEntry[], slug: string, now: Date = new Date()): SavedEntry[] {
  if (!SLUG_PATTERN.test(slug) || items.some((i) => i.slug === slug)) return items;
  return [{ slug, savedAt: now.toISOString() }, ...items].slice(0, MAX_SAVED);
}

export function removeSaved(items: SavedEntry[], slug: string): SavedEntry[] {
  return items.filter((i) => i.slug !== slug);
}
