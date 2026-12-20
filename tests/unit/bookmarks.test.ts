import { describe, expect, it } from "vitest";
import { addSaved, MAX_SAVED, parseSaved, removeSaved, serializeSaved } from "../../lib/bookmarks.ts";

const T = "2026-12-20T10:00:00.000Z";

describe("saved investors storage", () => {
  it("round-trips valid data", () => {
    const items = [{ slug: "kalaari-capital", savedAt: T }, { slug: "omnivore", savedAt: T }];
    expect(parseSaved(serializeSaved(items))).toEqual(items);
  });

  it("treats missing or corrupted values as an empty list", () => {
    for (const raw of [null, "", "{not json", "null", "[]", "42", '"text"', '{"v":2,"items":[]}', '{"v":1}', '{"v":1,"items":{}}']) {
      expect(parseSaved(raw)).toEqual([]);
    }
  });

  it("drops invalid entries and duplicates", () => {
    const raw = JSON.stringify({
      v: 1,
      items: [
        { slug: "omnivore", savedAt: T },
        { slug: "omnivore", savedAt: T },
        { slug: "Bad Slug", savedAt: T },
        { slug: "<script>", savedAt: T },
        { slug: "no-date" },
        { slug: "bad-date", savedAt: "yesterday" },
        null,
        "kalaari-capital",
        { slug: "kalaari-capital", savedAt: T },
      ],
    });
    expect(parseSaved(raw).map((i) => i.slug)).toEqual(["omnivore", "kalaari-capital"]);
  });

  it("caps the list", () => {
    const items = Array.from({ length: MAX_SAVED + 10 }, (_, i) => ({ slug: `fund-${i}`, savedAt: T }));
    expect(parseSaved(serializeSaved(items))).toHaveLength(MAX_SAVED);
  });

  it("adds newest first, ignores repeats and invalid slugs, and removes", () => {
    const now = new Date(T);
    let items = addSaved([], "omnivore", now);
    items = addSaved(items, "kalaari-capital", now);
    expect(items.map((i) => i.slug)).toEqual(["kalaari-capital", "omnivore"]);
    expect(addSaved(items, "omnivore", now)).toBe(items);
    expect(addSaved(items, "Not Valid", now)).toBe(items);
    expect(removeSaved(items, "kalaari-capital").map((i) => i.slug)).toEqual(["omnivore"]);
    expect(removeSaved(items, "missing")).toEqual(items);
  });
});
