// Proves that the public (publishable) key can read but cannot write.
// Run: npm run db:check-security
// Uses only NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
// Prints no key values.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local");
  process.exit(1);
}

const headers = { apikey: key, "Content-Type": "application/json", Prefer: "return=minimal" };
const fakeId = "00000000-0000-0000-0000-000000000000";
const results = [];

async function check(name, request, expectAllowed) {
  let status;
  let detail = "";
  try {
    const res = await fetch(url + request.path, { method: request.method ?? "GET", headers, body: request.body });
    status = res.status;
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      detail = json.code ? `${json.code} ${json.message ?? ""}`.trim() : Array.isArray(json) ? `${json.length} rows` : "";
    } catch {
      detail = text.slice(0, 80);
    }
  } catch (error) {
    status = "network error";
    detail = error instanceof Error ? error.message : String(error);
  }
  const allowed = typeof status === "number" && status >= 200 && status < 300;
  const pass = allowed === expectAllowed;
  results.push(pass);
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ->  ${status} ${detail}`);
}

const newFund = JSON.stringify({ slug: "public-write-test", name: "Public write test", source_url: "https://example.com" });

console.log("Public reads (should be allowed):");
await check("read funds", { path: "/rest/v1/funds?select=id,slug&limit=5" }, true);
await check("read team_members", { path: "/rest/v1/team_members?select=id&limit=1" }, true);
await check("read sources", { path: "/rest/v1/sources?select=id&limit=1" }, true);
await check("read scans", { path: "/rest/v1/scans?select=id&limit=1" }, true);
await check("read fund_contacts (public rows only)", { path: "/rest/v1/fund_contacts?select=id&limit=1" }, true);

console.log("\nPublic writes and hidden data (should be rejected):");
await check("insert a fund", { method: "POST", path: "/rest/v1/funds", body: newFund }, false);
await check("update funds", { method: "PATCH", path: `/rest/v1/funds?id=eq.${fakeId}`, body: JSON.stringify({ name: "x" }) }, false);
await check("delete funds", { method: "DELETE", path: `/rest/v1/funds?id=eq.${fakeId}` }, false);
await check(
  "insert a contact",
  {
    method: "POST",
    path: "/rest/v1/fund_contacts",
    body: JSON.stringify({ fund_id: fakeId, email: "x@example.com", contact_type: "generic", source_url: "https://example.com" }),
  },
  false,
);
await check("insert a source", { method: "POST", path: "/rest/v1/sources", body: JSON.stringify({ fund_id: fakeId, source_url: "https://example.com", source_type: "other" }) }, false);
await check("read rate_limits", { path: "/rest/v1/rate_limits?select=ip_hash&limit=1" }, false);
await check("write rate_limits", { method: "POST", path: "/rest/v1/rate_limits", body: JSON.stringify({ ip_hash: "0".repeat(64), action: "test", window_start: new Date().toISOString() }) }, false);
await check(
  "call increment_rate_limit",
  { method: "POST", path: "/rest/v1/rpc/increment_rate_limit", body: JSON.stringify({ p_ip_hash: "0".repeat(64), p_action: "test", p_window_seconds: 60 }) },
  false,
);

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed === 0 ? 0 : 1);
