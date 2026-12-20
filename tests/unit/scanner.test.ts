import { describe, expect, it } from "vitest";
import {
  classifyEmail,
  cleanEmail,
  extractContacts,
  findFollowLinks,
  isBlockedIp,
  isOnFundDomain,
  looksJavaScriptRendered,
  looksLikeBotCheck,
  looksLikeName,
  parseRobots,
  registeredDomain,
} from "../../lib/scanner/extract.ts";
import { scanMessage } from "../../lib/scanner/view.ts";

const PAGE = "https://www.acmevc.in/contact";
const DOMAIN = "acmevc.in";
const emails = (html: string) => extractContacts(html, PAGE, DOMAIN).map((c) => c.email).sort();

describe("extraction", () => {
  it("reads mailto links and visible text", () => {
    const html = `<body>
      <a href="mailto:Info@AcmeVC.in?subject=Hi">Write to us</a>
      <p>Pitches: pitch@acmevc.in.</p>
      <a href="mailto:a@acmevc.in,deals@acmevc.in">deals</a>
    </body>`;
    expect(emails(html)).toEqual(["a@acmevc.in", "deals@acmevc.in", "info@acmevc.in", "pitch@acmevc.in"]);
  });

  it("does not run neighbouring text into an address", () => {
    expect(emails("<div><span>hello@acmevc.in</span><span>Team</span></div>")).toEqual(["hello@acmevc.in"]);
  });

  it("ignores false matches, placeholders and other domains", () => {
    const html = `<body>
      <img src="logo@2x.png"> <p>icon@3x.webp name@example.com email@acmevc.in</p>
      <p>someone.personal@gmail.com partner@othervc.com</p>
      <p>Lookalike: info@acmevc.in.evil.com</p>
    </body>`;
    expect(emails(html)).toEqual([]);
  });

  it("does not decode hidden or obfuscated addresses", () => {
    const html = `<body>
      <a href="/cdn-cgi/l/email-protection#1a2b3c"><span class="__cf_email__" data-cfemail="1a2b3c">[email protected]</span></a>
      <p>info [at] acmevc [dot] in</p>
      <script>var e = "secret@acmevc.in";</script>
      <style>/* css@acmevc.in */</style>
    </body>`;
    expect(emails(html)).toEqual([]);
  });

  it("attaches a name only when the page links it to the address", () => {
    const html = `<body>
      <a href="mailto:priya@acmevc.in">Priya Sharma</a>
      <div class="card"><h3>Rahul Mehta</h3><p>Partner</p><a href="mailto:rahul.m@acmevc.in">Email</a></div>
      <div class="card"><h3>Anita Rao</h3><a href="mailto:investor.x@acmevc.in">Email</a></div>
      <a href="mailto:dev@acmevc.in">Email us</a>
      <div><strong>Karan Shah</strong> Contact: info@acmevc.in</div>
    </body>`;
    const byEmail = Object.fromEntries(extractContacts(html, PAGE, DOMAIN).map((c) => [c.email, c]));
    expect(byEmail["priya@acmevc.in"].personName).toBe("Priya Sharma");
    expect(byEmail["rahul.m@acmevc.in"].personName).toBe("Rahul Mehta");
    expect(byEmail["investor.x@acmevc.in"].personName).toBeNull(); // name does not match the address
    expect(byEmail["dev@acmevc.in"].personName).toBeNull();
    expect(byEmail["info@acmevc.in"]).toMatchObject({ contactType: "generic", personName: null });
    expect(byEmail["priya@acmevc.in"].sourceUrl).toBe(PAGE);
  });

  it("recognises names conservatively", () => {
    expect(looksLikeName("Vani Kola")).toBe(true);
    expect(looksLikeName("Email us")).toBe(false);
    expect(looksLikeName("Contact Team")).toBe(false);
    expect(looksLikeName("info@acmevc.in")).toBe(false);
    expect(looksLikeName("Madonna")).toBe(false);
  });

  it("cleans addresses", () => {
    expect(cleanEmail("  MAILTO:Info@AcmeVC.in. ")).toBe("info@acmevc.in");
    expect(cleanEmail("logo@2x.png")).toBeNull();
    expect(cleanEmail("a..b@acmevc.in")).toBeNull();
    expect(cleanEmail("user@localhost")).toBeNull();
  });
});

describe("classification", () => {
  it("separates generic inboxes from named people", () => {
    for (const e of ["info@x.in", "contact@x.in", "investments@x.in", "investor.relations@x.in", "pitch@x.in", "hello@x.in"]) {
      expect(classifyEmail(e)).toBe("generic");
    }
    for (const e of ["vani@x.in", "vani.kola@x.in", "rk@x.in", "info.priya@x.in"]) {
      expect(classifyEmail(e)).toBe("professional");
    }
  });

  it("only lets generic contacts be shown publicly (named people never get is_public)", () => {
    const [contact] = extractContacts('<a href="mailto:priya@acmevc.in">Priya Sharma</a>', PAGE, DOMAIN);
    expect(contact.contactType).toBe("professional");
  });
});

describe("domain checks", () => {
  it("finds the registered domain, including Indian second-level domains", () => {
    expect(registeredDomain("https://www.kalaari.com/team")).toBe("kalaari.com");
    expect(registeredDomain("https://www.primevp.in/")).toBe("primevp.in");
    expect(registeredDomain("https://fund.example.co.in/x")).toBe("example.co.in");
  });

  it("stays on the fund's domain, after any redirect", () => {
    expect(isOnFundDomain("https://acmevc.in/team", DOMAIN)).toBe(true);
    expect(isOnFundDomain("https://blog.acmevc.in/", DOMAIN)).toBe(true);
    expect(isOnFundDomain("https://acmevc.in.evil.com/", DOMAIN)).toBe(false);
    expect(isOnFundDomain("https://evil-acmevc.in/", DOMAIN)).toBe(false);
    expect(isOnFundDomain("ftp://acmevc.in/", DOMAIN)).toBe(false);
    expect(isOnFundDomain("https://user:pass@acmevc.in/", DOMAIN)).toBe(false);
    expect(isOnFundDomain("http://127.0.0.1/", DOMAIN)).toBe(false);
    expect(isOnFundDomain("http://[::1]/", DOMAIN)).toBe(false);
    expect(isOnFundDomain("not a url", DOMAIN)).toBe(false);
  });

  it("blocks private and internal IP addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.5.4", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fc00::1", "fe80::1", "::ffff:127.0.0.1", "not-an-ip"]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "76.76.21.21", "2606:4700:4700::1111"]) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });

  it("follows contact, team and about links on the fund's domain, contact first", () => {
    const html = `<body>
      <a href="/about-us">About</a> <a href="/portfolio">Portfolio</a>
      <a href="https://acmevc.in/team#top">Our team</a> <a href="/reach-us">Get in touch</a>
      <a href="https://othervc.com/contact">Contact</a> <a href="/contact.pdf">Contact (PDF)</a>
      <a href="mailto:info@acmevc.in">contact</a> <a href="https://www.linkedin.com/company/acme/people">People</a>
    </body>`;
    expect(findFollowLinks(html, "https://acmevc.in/", DOMAIN)).toEqual([
      "https://acmevc.in/reach-us",
      "https://acmevc.in/team",
      "https://acmevc.in/about-us",
    ]);
  });
});

describe("robots.txt", () => {
  it("respects rules for FundLensBot and for all crawlers", () => {
    const rules = parseRobots("https://acmevc.in/robots.txt", "User-agent: *\nDisallow: /private\n\nUser-agent: FundLensBot\nDisallow: /team\n");
    expect(rules.isAllowed("https://acmevc.in/contact")).toBe(true);
    expect(rules.isAllowed("https://acmevc.in/team")).toBe(false);
    const all = parseRobots("https://acmevc.in/robots.txt", "User-agent: *\nDisallow: /\n");
    expect(all.isAllowed("https://acmevc.in/")).toBe(false);
    expect(parseRobots("https://acmevc.in/robots.txt", "").isAllowed("https://acmevc.in/")).toBe(true);
  });
});

describe("pages the scanner cannot read", () => {
  it("detects pages built with JavaScript and bot checks", () => {
    expect(looksJavaScriptRendered('<html><body><div id="root"></div><script src="/app.js"></script></body></html>')).toBe(true);
    expect(looksJavaScriptRendered(`<body><p>${"We back founders building in India. ".repeat(10)}</p><script></script></body>`)).toBe(false);
    expect(looksLikeBotCheck(403, new Headers(), "<title>Just a moment...</title>")).toBe(true);
    expect(looksLikeBotCheck(200, new Headers({ "cf-mitigated": "challenge" }), "")).toBe(true);
    expect(looksLikeBotCheck(200, new Headers(), "<p>Just a moment, loading</p>")).toBe(false);
  });

  it("never reports a failed or blocked scan as having no contacts", () => {
    for (const [status, reason] of [["blocked", "robots_disallowed"], ["failed", "javascript"], ["failed", "unreachable"], ["blocked", "bot_check"]] as const) {
      const message = scanMessage(status, reason, 0, 0);
      expect(message).toContain("does not mean the fund has no public contacts");
      expect(message).not.toMatch(/^No email addresses/);
    }
    expect(scanMessage("success", null, 5, 0)).toBe("No email addresses are listed on the 5 pages we checked.");
    expect(scanMessage("partial", "budget", 3, 1)).toContain("may list more");
  });
});
