import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const origin = "https://pm-in-a-box.org";
const failures = [];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === ".context" || entry.name === "node_modules") continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(target));
    else files.push(target);
  }
  return files;
}

function fail(file, message) {
  failures.push((path.relative(root, file) || ".") + ": " + message);
}

function matches(source, pattern) {
  return [...source.matchAll(pattern)];
}

function pageUrl(file) {
  const relative = path.relative(root, file).split(path.sep).join("/");
  if (relative === "index.html") return origin + "/";
  return origin + "/" + relative.replace(/index\.html$/, "");
}

function attribute(tag, name) {
  const match = tag.match(new RegExp("\\b" + name + "=\"([^\"]*)\""));
  return match?.[1] ?? null;
}

async function assertLocalTarget(sourceFile, reference, htmlByFile) {
  if (
    !reference ||
    reference.startsWith("#") ||
    reference.startsWith("http://") ||
    reference.startsWith("https://") ||
    reference.startsWith("mailto:") ||
    reference.startsWith("tel:") ||
    reference.startsWith("data:")
  ) {
    if (reference?.startsWith("#")) {
      const id = reference.slice(1);
      if (id && !htmlByFile.get(sourceFile)?.includes("id=\"" + id + "\"")) {
        fail(sourceFile, "missing local anchor #" + id);
      }
    }
    return;
  }

  const parts = reference.split("#", 2);
  const withoutFragment = parts[0];
  const fragment = parts[1];
  const withoutQuery = withoutFragment.split("?", 1)[0];
  const resolved = withoutQuery.startsWith("/")
    ? path.join(root, withoutQuery.slice(1))
    : path.resolve(path.dirname(sourceFile), withoutQuery);
  let target = resolved;
  try {
    if ((await stat(target)).isDirectory()) target = path.join(target, "index.html");
  } catch {
    if (withoutQuery.endsWith("/")) target = path.join(target, "index.html");
  }

  try {
    const targetStat = await stat(target);
    if (!targetStat.isFile()) fail(sourceFile, "local target is not a file: " + reference);
  } catch {
    fail(sourceFile, "missing local target: " + reference);
    return;
  }

  if (fragment && target.endsWith(".html")) {
    const targetHtml = htmlByFile.get(target) ?? await readFile(target, "utf8");
    if (!targetHtml.includes("id=\"" + fragment + "\"")) {
      fail(sourceFile, "missing target anchor: " + reference);
    }
  }
}

const files = await walk(root);
const htmlFiles = files.filter((file) => file.endsWith(".html")).sort();
const htmlByFile = new Map(
  await Promise.all(htmlFiles.map(async (file) => [file, await readFile(file, "utf8")]))
);
const indexableUrls = new Set();
const indexedMetadata = [];

for (const file of htmlFiles) {
  const html = htmlByFile.get(file);
  const noindex = /<meta\s+name="robots"\s+content="[^"]*\bnoindex\b/i.test(html);

  if (!/^<!doctype html>/i.test(html)) fail(file, "missing HTML doctype");
  if (!/<html\s+lang="en-US">/i.test(html)) fail(file, "expected lang=\"en-US\"");
  if (html.includes("\u2014") || html.includes("&mdash;")) fail(file, "contains an em dash");
  if (/\bself-host(?:ed|ing)?\b|\bagentic harness\b|\bfully open source\b/i.test(html)) {
    fail(file, "contains retired product positioning");
  }

  const titles = matches(html, /<title>([^<]+)<\/title>/gi);
  const descriptions = matches(html, /<meta\s+name="description"\s+content="([^"]+)"\s*\/?>/gi);
  const canonicals = matches(html, /<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/gi);
  const headings = matches(html, /<h1(?:\s[^>]*)?>/gi);
  const robots = matches(html, /<meta\s+name="robots"\s+content="([^"]+)"\s*\/?>/gi);

  if (titles.length !== 1) fail(file, "expected one title, found " + titles.length);
  if (descriptions.length !== 1) fail(file, "expected one meta description, found " + descriptions.length);
  if (canonicals.length !== 1) fail(file, "expected one canonical, found " + canonicals.length);
  if (headings.length !== 1) fail(file, "expected one h1, found " + headings.length);
  if (robots.length !== 1) fail(file, "expected one robots meta tag, found " + robots.length);

  if (!noindex) {
    const expectedUrl = pageUrl(file);
    indexableUrls.add(expectedUrl);
    if (canonicals[0]?.[1] !== expectedUrl) fail(file, "canonical must be " + expectedUrl);
    const title = titles[0]?.[1] ?? "";
    const description = descriptions[0]?.[1] ?? "";
    indexedMetadata.push({ file, title, description });
    if (title.length < 25 || title.length > 65) fail(file, "title length is " + title.length + ", expected 25-65");
    if (description.length < 100 || description.length > 170) {
      fail(file, "description length is " + description.length + ", expected 100-170");
    }
    if (!html.includes("<meta property=\"og:url\" content=\"" + expectedUrl + "\"")) fail(file, "missing matching og:url");
    if (!/<meta\s+property="og:title"\s+content="[^"]+"/i.test(html)) fail(file, "missing og:title");
    if (!/<meta\s+property="og:description"\s+content="[^"]+"/i.test(html)) fail(file, "missing og:description");
    if (!/<meta\s+property="og:image"\s+content="https:\/\/pm-in-a-box\.org\/og-image\.png"/i.test(html)) {
      fail(file, "missing canonical og:image");
    }
    if (!/<meta\s+name="twitter:card"\s+content="summary_large_image"/i.test(html)) {
      fail(file, "missing large Twitter card");
    }
    if (!/<meta\s+name="twitter:image"\s+content="https:\/\/pm-in-a-box\.org\/og-image\.png"/i.test(html)) {
      fail(file, "missing canonical twitter:image");
    }
  }

  const jsonLdScripts = matches(html, /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi);
  if (!noindex && jsonLdScripts.length === 0) fail(file, "missing JSON-LD");
  for (const script of jsonLdScripts) {
    try {
      JSON.parse(script[1]);
    } catch (error) {
      fail(file, "invalid JSON-LD: " + error.message);
    }
  }

  const ids = matches(html, /\sid="([^"]+)"/gi).map((match) => match[1]);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicateIds.length) fail(file, "duplicate ids: " + duplicateIds.join(", "));

  for (const image of matches(html, /<img\b[^>]*>/gi)) {
    if (attribute(image[0], "alt") === null) fail(file, "image missing alt: " + image[0]);
  }

  const references = matches(html, /\b(?:href|src)="([^"]+)"/gi).map((match) => match[1]);
  for (const reference of references) await assertLocalTarget(file, reference, htmlByFile);
}

for (const field of ["title", "description"]) {
  const pagesByValue = new Map();
  for (const metadata of indexedMetadata) {
    const pages = pagesByValue.get(metadata[field]) ?? [];
    pages.push(metadata.file);
    pagesByValue.set(metadata[field], pages);
  }
  for (const pages of pagesByValue.values()) {
    if (pages.length < 2) continue;
    for (const file of pages) fail(file, "duplicate " + field + " across indexable pages");
  }
}

const homeFile = path.join(root, "index.html");
const homeHtml = htmlByFile.get(homeFile) ?? "";
for (const retiredClaim of ["Desktop and mobile", "Free during beta", "free during beta"]) {
  if (homeHtml.includes(retiredClaim)) fail(homeFile, "contains retired availability claim: " + retiredClaim);
}
for (const requiredClaim of [
  "Anything you can do on a computer, PM in a Box can do.",
  "$100 a month per Box",
  "Google Chat",
  // December 8: chat platforms, PM software and AI models, in line with
  // apmhelp.com/pm-in-a-box (private beta since December 5).
  "It also works in Slack, Microsoft Teams, iMessage and WhatsApp.",
  "No. PM in a Box works in Google Chat, Slack, Microsoft Teams, iMessage and WhatsApp.",
  "PM in a Box is built to run on the AI model you prefer",
  "Yes. PM in a Box works with AppFolio, Buildium, Rentvine, Yardi and other property management software.",
  "<li>Now in private beta</li>",
  // December 2 product points: why it is different, and the model question.
  "A chat assistant answers. A super employee follows through.",
  // December 8: the name is "super employee", as on apmhelp.com/pm-in-a-box.
  "<h1>The super employee for&nbsp;<em>property management teams.</em></h1>",
  "Can I use a different AI model?"
]) {
  if (!homeHtml.includes(requiredClaim)) fail(homeFile, "missing product direction statement: " + requiredClaim);
}
if (!homeHtml.includes("id=\"why-different\"")) fail(homeFile, "missing section #why-different");

// December 2 product points: the Security page's added cards.
const securityFile = path.join(root, "security", "index.html");
const securityHtml = htmlByFile.get(securityFile) ?? "";
for (const requiredPoint of ["Your Box is yours", "Its own login, like an employee", "Leaving is clean"]) {
  if (!securityHtml.includes(requiredPoint)) fail(securityFile, "missing security point: " + requiredPoint);
}

// Marketing pages follow the December 2026 product direction. The legal
// pages are excluded: their text changes only through a legal review.
// Tags are stripped first so class names and URLs do not count; JSON-LD text
// stays in because search engines read it.
const legalFiles = new Set([path.join(root, "privacy", "index.html"), path.join(root, "eula", "index.html")]);
const retiredTerms = [
  /hosted beta/i,
  /\bconnectors?\b/i,
  /desktop app/i,
  /open[- ]source/i,
  /github/i,
  /single player/i,
  /team of agents/i,
  /the warehouse/i,
  /voice calls?/i,
  /flow builder/i,
  /\bMCP\b/,
  /almost anything/i,
  // Private beta since December 5, 2026: the alpha stage is over.
  /\balpha\b/i,
  // "Super employee" replaced "AI teammate" on December 5, 2026.
  /\bsuper assistant\b/i,
  /\bAI teammate\b/i
];
// The Compare page quotes the owners' approved comparison, which describes
// Claude's and ChatGPT's connector catalogs. Only that one term is allowed
// there; every other retired term is still checked on it.
const compareFile = path.join(root, "compare", "index.html");
const connectorTerm = retiredTerms.find((term) => term.source.includes("connectors?"));
for (const file of htmlFiles) {
  if (legalFiles.has(file)) continue;
  const text = htmlByFile.get(file).replace(/<[^>]+>/g, " ");
  for (const term of retiredTerms) {
    if (file === compareFile && term === connectorTerm) continue;
    if (term.test(text)) fail(file, "contains retired wording " + term);
  }
}

// Every page with the primary menu links to the Compare page, in the header
// menu (which is also the phone menu) and in the footer product list.
for (const file of htmlFiles) {
  const html = htmlByFile.get(file);
  const primaryNav = html.match(/<nav class="site-nav" id="primary-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  if (primaryNav === undefined) continue;
  if (!primaryNav.includes("href=\"/compare/\"")) fail(file, "primary menu is missing the Compare link");
  const productNav = html.match(/<nav aria-label="Product">([\s\S]*?)<\/nav>/)?.[1];
  if (productNav !== undefined && !productNav.includes("href=\"/compare/\"")) {
    fail(file, "footer product list is missing the Compare link");
  }
}

// The Compare page: approved wording from the owners' comparison (December
// 2026). Whitespace is normalized so line wrapping in the HTML does not matter.
const compareHtml = htmlByFile.get(compareFile);
if (!compareHtml) {
  fail(compareFile, "Compare page is missing");
} else {
  const compareText = compareHtml.replace(/\s+/g, " ");
  if (!compareText.includes("<h1>Built for your whole team, not one person in one chat</h1>")) {
    fail(compareFile, "missing the approved headline");
  }
  if (!compareText.includes("<title>PM in a Box vs. Claude and ChatGPT</title>")) {
    fail(compareFile, "missing the page title");
  }
  const compareRows = [
    "Multiplayer: your whole team works with one shared AI coworker",
    "Lives in the chat apps your team already uses",
    "Has its own login, so you set its permissions like a staff member's",
    "Remembers context from one conversation to the next",
    "Shared team memory: work becomes company knowledge, not one person's chat history",
    "Keeps working after you close the chat",
    "Builds full automated workflows, connects them to your other automations and keeps them running for months",
    "Headless PMS: connect your PM software, then work in it from chat without ever opening its website",
    "Connects to any system you use, not just what's in a connector catalog",
    "Works with your inbox, Google Workspace and files",
    "Model agnostic: not tied to one AI company",
    "Switches models by task to cut token costs and save you money",
    "Asks before important actions",
    "Reads your PM software by default and changes it only if you allow it"
  ];
  const rowHeaders = matches(compareText, /<th scope="row">([^<]+)<\/th>/g).map((match) => match[1]);
  if (rowHeaders.length !== compareRows.length) {
    fail(compareFile, "expected " + compareRows.length + " feature rows, found " + rowHeaders.length);
  }
  for (const row of compareRows) {
    if (!rowHeaders.includes(row)) fail(compareFile, "missing feature row: " + row);
  }
  for (const group of ["Team and multiplayer", "Continuity and memory", "Connections and model choice", "Security and control"]) {
    if (!compareText.includes("<th scope=\"rowgroup\">" + group + "</th>")) fail(compareFile, "missing table group: " + group);
  }
  // Each feature row has three answers, and each answer's mark carries a
  // text label, so the marks never rely on colour alone.
  const markLabels = matches(compareText, /<span class="sr-only">(Included|Partly|Not offered)\. <\/span>/g);
  if (markLabels.length !== compareRows.length * 3) {
    fail(compareFile, "expected " + compareRows.length * 3 + " labelled marks, found " + markLabels.length);
  }
  for (const sentence of [
    "Compared December 2026 from each company's public product pages.",
    "Beta: $100 a month per Box, plus your own AI plan",
    // December 31: every early access button says "Request an invitation".
    "Request an invitation"
  ]) {
    if (!compareText.includes(sentence)) fail(compareFile, "missing approved sentence: " + sentence);
  }
}
// December 31: invitations by referral. No page offers to start or apply on
// one's own; the request form (home #request, early access #apply) asks who
// referred the person and for the number of units, and says that without a
// referral the same form joins the waiting list.
for (const file of htmlFiles) {
  if (/Apply for early access|Get started/i.test(htmlByFile.get(file).replace(/<[^>]+>/g, " "))) {
    fail(file, "offers to apply or get started; the button is \"Request an invitation\"");
  }
}
for (const [file, anchor] of [[homeFile, "request"], [path.join(root, "early-access", "index.html"), "apply"]]) {
  const html = htmlByFile.get(file) ?? "";
  const text = html.replace(/\s+/g, " ");
  if (!html.includes("id=\"" + anchor + "\"")) fail(file, "missing the request form section #" + anchor);
  for (const needed of [
    "name=\"referred_by\"",
    "name=\"units_under_management\"",
    "id=\"apply-success-waitlist\"",
    "Invitations go out by referral from an existing Box owner or their super employee.",
    "Leave this empty to join the waiting list."
  ]) {
    if (!text.includes(needed)) fail(file, "request form is missing: " + needed);
  }
  if (/<input[^>]*name="referred_by"[^>]*\brequired\b/.test(html)) {
    fail(file, "the referral must stay optional: empty means the waiting list");
  }
}

// License scope belongs in the agreement, not in marketing copy. Assert the
// home page does not restate it, so the two cannot drift apart again.
if (/noncommercial|non-commercial/i.test(homeHtml)) {
  fail(homeFile, "restates license scope; leave licensing to /eula/");
}

const termsFile = path.join(root, "eula", "index.html");
const termsHtml = htmlByFile.get(termsFile) ?? "";
const normalizedTermsHtml = termsHtml.replace(/\s+/g, " ");
for (const requiredTerm of [
  "Noncommercial product license",
  "Commercial use is prohibited without written permission",
  "We do not attest to any Marketplace Content",
  "License you grant for marketplace submissions",
  "desktop application is not publicly released",
  "enabled policy-change"
]) {
  if (!normalizedTermsHtml.includes(requiredTerm)) fail(termsFile, "missing required agreement term: " + requiredTerm);
}

// Packs are not live yet: the page must say so.
const packsFile = path.join(root, "packs", "index.html");
const packsHtml = htmlByFile.get(packsFile) ?? "";
if (!/coming soon/i.test(packsHtml)) fail(packsFile, "Packs page must label Packs as coming soon");

const sitemapFile = path.join(root, "sitemap.xml");
const sitemap = await readFile(sitemapFile, "utf8");
const sitemapUrls = new Set(matches(sitemap, /<loc>([^<]+)<\/loc>/g).map((match) => match[1]));
for (const url of indexableUrls) {
  if (!sitemapUrls.has(url)) fail(sitemapFile, "missing indexable URL " + url);
}
for (const url of sitemapUrls) {
  if (!indexableUrls.has(url)) fail(sitemapFile, "contains non-indexable or unknown URL " + url);
}

const robotsFile = path.join(root, "robots.txt");
const robotsText = await readFile(robotsFile, "utf8");
if (!/^User-agent:\s*\*$/m.test(robotsText)) fail(robotsFile, "missing wildcard user agent");
if (!/^Allow:\s*\/$/m.test(robotsText)) fail(robotsFile, "missing root allow rule");
if (!/^Sitemap:\s*https:\/\/pm-in-a-box\.org\/sitemap\.xml$/m.test(robotsText)) {
  fail(robotsFile, "missing canonical sitemap directive");
}

for (const file of files.filter((candidate) => /\.(?:html|css|js|md|xml|txt|json|yml)$/i.test(candidate))) {
  const source = await readFile(file, "utf8");
  if (source.includes("\u2014") || source.includes("&mdash;")) fail(file, "contains an em dash");
}

if (failures.length) {
  console.error("Site checks failed (" + failures.length + "):");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}

console.log("Site checks passed for " + htmlFiles.length + " HTML pages and " + indexableUrls.size + " sitemap URLs.");
