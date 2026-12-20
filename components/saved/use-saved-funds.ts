"use client";

import { useSyncExternalStore } from "react";
import { addSaved, parseSaved, removeSaved, serializeSaved, STORAGE_KEY, type SavedEntry } from "@/lib/bookmarks";

/*
 * A tiny store around localStorage, read with useSyncExternalStore so the
 * server render and the first browser render agree (nothing saved yet), and
 * the real list appears right after hydration.
 * If localStorage is unavailable (blocked, private mode, full), the list is
 * kept in memory for this visit only.
 */

let storageChecked = false;
let storage: Storage | null = null;
let memoryValue: string | null = null;
let cache: { raw: string | null; items: SavedEntry[] } | null = null;
const listeners = new Set<() => void>();

function getStorage(): Storage | null {
  if (!storageChecked) {
    storageChecked = true;
    try {
      const s = window.localStorage;
      const probe = "fundlens:probe";
      s.setItem(probe, probe);
      s.removeItem(probe);
      storage = s;
    } catch {
      storage = null;
    }
  }
  return storage;
}

function readRaw(): string | null {
  const s = getStorage();
  if (!s) return memoryValue;
  try {
    return s.getItem(STORAGE_KEY);
  } catch {
    return memoryValue;
  }
}

function getSnapshot(): SavedEntry[] {
  const raw = readRaw();
  if (!cache || cache.raw !== raw) cache = { raw, items: parseSaved(raw) };
  return cache.items;
}

function write(items: SavedEntry[]) {
  const raw = serializeSaved(items);
  memoryValue = raw;
  const s = getStorage();
  if (s) {
    try {
      s.setItem(STORAGE_KEY, raw);
    } catch {
      // Full or blocked: keep it in memory for this visit.
      storage = null;
    }
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage); // changes from other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const serverSnapshot = () => null;

export function useSavedFunds() {
  /** null until the browser has read storage (and always on the server). */
  const items = useSyncExternalStore<SavedEntry[] | null>(subscribe, getSnapshot, serverSnapshot);
  const persistent = useSyncExternalStore(subscribe, () => getStorage() !== null, () => true);

  return {
    items,
    persistent,
    isSaved: (slug: string) => items?.some((i) => i.slug === slug) ?? false,
    toggle: (slug: string) => {
      const current = getSnapshot();
      write(current.some((i) => i.slug === slug) ? removeSaved(current, slug) : addSaved(current, slug));
    },
    remove: (slug: string) => write(removeSaved(getSnapshot(), slug)),
  };
}
