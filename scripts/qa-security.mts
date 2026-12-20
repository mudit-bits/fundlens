/**
 * Phase 9 database and security checks. Read-only, except a duplicate-contact
 * test row that is removed again. Never prints secret values.
 *   node --env-file=.env.local scripts/qa-security.mts [--live https://fundlens-nu.vercel.app]
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const anthropic = process.env.ANTHROPIC_API_KEY ?? "";
const liveIndex = process.argv.indexOf("--live");
const live = liveIndex > 0 ? process.argv[liveIndex + 1] : null;

const opts = { auth: { persistSession: false } };
const anon = createClient(url, publishable, opts);
const admin = createClient(url, secret, opts);

let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

// --- Database --------------------------------------------------------------
const funds = await anon.from("funds").select("id, slug, name");
check("funds load with the public key", !funds.error && (funds.data?.length ?? 0) > 0, `${funds.data?.length ?? 0} funds`);
const fundId = funds.data?.[0]?.id ?? "";

const dupEmail = "qa-duplicate@example-qa.invalid";
const row = { fund_id: fundId, email: dupEmail, contact_type: "generic", source_url: "https://example.com/", discovery_method: "manual" };
const first = await admin.from("fund_contacts").insert(row);
const second = await admin.from("fund_contacts").insert(row);
await admin.from("fund_contacts").delete().eq("email", dupEmail);
check("duplicate contacts are prevented", !first.error && second.error?.code === "23505", second.error?.code ?? first.error?.message ?? "second insert succeeded");
const upper = await admin.from("fund_contacts").insert({ ...row, email: "QA@Example-qa.invalid" });
await admin.from("fund_contacts").delete().eq("email", "QA@Example-qa.invalid");
check("upper-case emails are rejected", !!upper.error);

// --- Public writes ---------------------------------------------------------
const tables = ["funds", "team_members", "fund_contacts", "sources", "scans", "rate_limits"] as const;
for (const table of tables) {
  const ins = await anon.from(table).insert({} as never);
  const upd = await anon.from(table).update({ id: "00000000-0000-0000-0000-000000000000" } as never).neq("id", "00000000-0000-0000-0000-000000000000").select();
  const del = await anon.from(table).delete().neq("id", "00000000-0000-0000-0000-000000000000").select();
  const blocked = (r: { error: unknown; data: unknown[] | null }) => !!r.error || (r.data ?? []).length === 0;
  check(`public insert/update/delete rejected: ${table}`, !!ins.error && blocked(upd) && blocked(del));
}
const rpc = await anon.rpc("increment_rate_limit", { p_ip_hash: "0".repeat(64), p_action: "qa", p_window_seconds: 60 });
check("public cannot call increment_rate_limit", !!rpc.error);

// --- Hidden contacts -------------------------------------------------------
const pub = await anon.from("fund_contacts").select("email, is_public");
const all = await admin.from("fund_contacts").select("is_public");
const hidden = (all.data ?? []).filter((c) => !c.is_public).length;
check(
  "hidden contacts are not readable",
  !pub.error && (pub.data ?? []).every((c) => c.is_public) && (pub.data?.length ?? 0) === (all.data?.length ?? 0) - hidden,
  `${pub.data?.length ?? 0} public visible, ${hidden} hidden`,
);
const rl = await anon.from("rate_limits").select("ip_hash");
check("rate-limit rows are not readable", !!rl.error || (rl.data ?? []).length === 0);

// --- Secrets ---------------------------------------------------------------
const values = [secret, anthropic].filter((v) => v.length > 10);
// Key formats: Supabase secret keys, Anthropic keys, and legacy JWT keys ("service_role" alone is a role name, not a key).
const patterns = [/sb_secret_[A-Za-z0-9_-]{10,}/, /sk-ant-[A-Za-z0-9_-]{10,}/, /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/];
const leaks = (text: string) => values.some((v) => text.includes(v)) || patterns.some((p) => p.test(text));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}
const browserFiles = files(".next/static").filter((f) => /\.(js|css|html|json)$/.test(f));
check("no secret in built browser code", !browserFiles.some((f) => leaks(readFileSync(f, "utf8"))), `${browserFiles.length} files`);

const history = execFileSync("git", ["log", "-p", "--all", "--no-color"], { maxBuffer: 512 * 1024 * 1024 }).toString();
check("no secret in Git history", !leaks(history));
const tracked = execFileSync("git", ["ls-files"]).toString().split("\n");
check("no .env.local in Git", !tracked.some((f) => /(^|\/)\.env(\.local)?$/.test(f)));

if (live) {
  const html = await (await fetch(live)).text();
  const scripts = [...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]);
  let leaked = leaks(html);
  for (const src of scripts) leaked ||= leaks(await (await fetch(live + src)).text());
  check("no secret in live browser code", !leaked, `${scripts.length} scripts`);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exitCode = failed ? 1 : 0;
