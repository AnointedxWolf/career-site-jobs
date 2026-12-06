#!/usr/bin/env node
// Builds the Career Site Jobs website from the same data as the Apify listings: the job-system table and
// samples in ../apify-tools/scripts, plus data/competitors.json (dated snapshot).
//   node build.mjs            -> docs/    (full HTML pages, sitemap.xml, robots.txt, .nojekyll, IndexNow key)
//                                          GitHub Pages serves docs/ on the main branch: https://anointedxwolf.github.io/career-site-jobs/
//   node build.mjs --preview  -> preview/ (same pages with a "draft" banner; index.html without <html>/<head>
//                                          wrapper, the way a claude.ai artifact wants it)
// After a rebuild: commit + push, then tell Bing and other IndexNow engines: node indexnow.mjs [page.html ...]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ATS, cadence, extraTasks } from "../apify-tools/scripts/make-ats-actors.mjs";
import { PRESETS } from "../apify-tools/scripts/make-preset-actors.mjs";
import { DEFAULT_BASE, INDEXNOW_KEY } from "./config.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SAMPLES = JSON.parse(readFileSync(join(ROOT, "../apify-tools/scripts/ats-samples.json"), "utf8"));
const COMPETITORS = JSON.parse(readFileSync(join(ROOT, "data/competitors.json"), "utf8"));
const PREVIEW = process.argv.includes("--preview");
const OUT = join(ROOT, PREVIEW ? "preview" : "docs");
const BASE = process.env.BASE_URL ?? DEFAULT_BASE;
const CHECKED = "December 1, 2026";
const APIFY = "https://apify.com/trap_check";
const MAIN = `${APIFY}/career-site-jobs`;
const REGION = { recruitee: ["NL"], personio: [] };
const ORDER = ["workday", "greenhouse", "lever", "ashby", "icims", "oracle", "workable", "bamboohr", "paylocity", "recruitee", "personio"];

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const short = (n) => { const v = Number(String(n).replace(/[^0-9]/g, "")); return v >= 1000 ? `${Math.floor(v / 1000)}K+` : `${v}+`; };
const file = (ats) => `${ats}.html`;
const code = (lang, text) => `<figure class="code"><figcaption>${esc(lang)}</figcaption><pre><code>${esc(text)}</code></pre></figure>`;

const CSS = `
/* Layout: one 64rem reading column. Home = facts, system grid, API call, reference. System pages read like API docs. */
:root {
  --bg: #f5f7fa; --surface: #ffffff; --ink: #14213a; --muted: #55647a; --line: #d8dfe9;
  --accent: #0a6b66; --accent-ink: #ffffff; --accent-soft: #e1f0ee;
  --code-bg: #101b2c; --code-ink: #d9e4f1; --code-label: #8fa3bd;
  --note-bg: #fff4dc; --note-ink: #5a4100;
  --font-body: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-display: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, "Cascadia Code", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg: #0c131f; --surface: #121b29; --ink: #e4eaf2; --muted: #9babbf; --line: #24324a;
  --accent: #4fc2b8; --accent-ink: #062320; --accent-soft: #143230;
  --code-bg: #08101b; --code-ink: #d5e1ef; --code-label: #7f93ad;
  --note-bg: #3a2e12; --note-ink: #f3dfae; color-scheme: dark; } }
:root[data-theme="dark"] {
  --bg: #0c131f; --surface: #121b29; --ink: #e4eaf2; --muted: #9babbf; --line: #24324a;
  --accent: #4fc2b8; --accent-ink: #062320; --accent-soft: #143230;
  --code-bg: #08101b; --code-ink: #d5e1ef; --code-label: #7f93ad;
  --note-bg: #3a2e12; --note-ink: #f3dfae; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 var(--font-body); }
.wrap { max-width: 64rem; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
a { color: var(--accent); text-underline-offset: 2px; }
a:focus-visible, summary:focus-visible, .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.draft { background: var(--note-bg); color: var(--note-ink); font-size: .9rem; }
.draft .wrap { padding-block: .5rem; }
header.top { border-bottom: 1px solid var(--line); background: var(--surface); }
header.top .wrap { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1.25rem; padding-block: .8rem; }
.brand { font: 700 1.05rem/1.2 var(--font-display); color: var(--ink); text-decoration: none; letter-spacing: -.01em; margin-right: auto; }
.brand span { color: var(--accent); }
nav.links { display: flex; flex-wrap: wrap; gap: .25rem 1rem; font-size: .95rem; }
nav.links a { color: var(--muted); text-decoration: none; }
nav.links a:hover, nav.links a[aria-current] { color: var(--ink); }
main .wrap { padding-block: 2rem 3rem; }
.crumbs { font-size: .85rem; color: var(--muted); }
.crumbs a { color: var(--muted); }
h1, h2, h3 { font-family: var(--font-display); line-height: 1.2; text-wrap: balance; letter-spacing: -.015em; }
h1 { font-size: clamp(2rem, 4.5vw, 2.9rem); margin: .4rem 0 .8rem; max-width: 22ch; }
h2 { font-size: 1.55rem; margin: 3rem 0 .75rem; }
h3 { font-size: 1.1rem; margin: 1.5rem 0 .4rem; }
p, li { max-width: 68ch; }
.lead { font-size: 1.15rem; color: var(--muted); max-width: 60ch; margin: 0 0 1.25rem; }
.eyebrow { text-transform: uppercase; letter-spacing: .08em; font-size: .78rem; font-weight: 600; color: var(--accent); margin: 0; }
.ctas { display: flex; flex-wrap: wrap; gap: .75rem; margin: 1.25rem 0 0; }
.btn { display: inline-block; padding: .65rem 1.05rem; border-radius: 6px; font-weight: 600; text-decoration: none; border: 1px solid var(--accent); }
.btn.primary { background: var(--accent); color: var(--accent-ink); }
.btn.secondary { color: var(--accent); background: transparent; }
dl.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; margin: 2rem 0 0; }
dl.facts div { background: var(--surface); padding: .85rem 1rem; }
dl.facts dt { font-size: .78rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
dl.facts dd { margin: .15rem 0 0; font: 600 1.35rem/1.2 var(--font-display); font-variant-numeric: tabular-nums; }
.systems { display: grid; grid-template-columns: repeat(auto-fill, minmax(14.5rem, 1fr)); gap: .75rem; padding: 0; list-style: none; }
.systems a { display: block; height: 100%; padding: .85rem 1rem; background: var(--surface); border: 1px solid var(--line); border-radius: 8px; text-decoration: none; color: var(--ink); }
.systems a:hover { border-color: var(--accent); }
.systems strong { display: block; font: 600 1.05rem/1.3 var(--font-display); }
.systems span { font-size: .88rem; color: var(--muted); font-variant-numeric: tabular-nums; }
.presets { padding: 0; list-style: none; display: grid; gap: .6rem; }
.presets li { max-width: none; }
figure.code { margin: 1rem 0; min-width: 0; }
figure.code figcaption { font: 600 .75rem/1 var(--font-mono); text-transform: uppercase; letter-spacing: .08em; color: var(--code-label); background: var(--code-bg); padding: .7rem 1rem 0; border-radius: 8px 8px 0 0; }
figure.code pre { margin: 0; background: var(--code-bg); color: var(--code-ink); padding: .6rem 1rem 1rem; border-radius: 0 0 8px 8px; overflow-x: auto; font: .85rem/1.55 var(--font-mono); }
code { font-family: var(--font-mono); font-size: .9em; }
p code, li code, td code { background: var(--accent-soft); padding: .05rem .3rem; border-radius: 4px; }
.table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); }
table { border-collapse: collapse; width: 100%; font-size: .93rem; }
th, td { text-align: left; vertical-align: top; padding: .6rem .8rem; border-bottom: 1px solid var(--line); }
th { font-size: .78rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); font-weight: 600; }
tr:last-child td { border-bottom: 0; }
td.num { font-variant-numeric: tabular-nums; white-space: nowrap; }
tr.ours td { background: var(--accent-soft); }
details { border-bottom: 1px solid var(--line); padding: .75rem 0; }
summary { cursor: pointer; font-weight: 600; }
details p { margin: .5rem 0 0; }
.grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr)); gap: 1.25rem; }
.grid2 > * { min-width: 0; }
.muted { color: var(--muted); }
footer.bottom { border-top: 1px solid var(--line); color: var(--muted); font-size: .88rem; }
footer.bottom .wrap { padding-block: 1.5rem 2.5rem; }
footer.bottom p { max-width: none; }
@media (prefers-reduced-motion: reduce) { * { scroll-behavior: auto; } }
`;

function nav(current) {
  const l = (href, label, key) => `<a href="${href}"${current === key ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<header class="top"><div class="wrap">
<a class="brand" href="index.html">Career Site <span>Jobs</span></a>
<nav class="links" aria-label="Main">${l("index.html#systems", "Job systems", "systems")}${l("compare.html", "Compare", "compare")}${l("index.html#pricing", "Pricing", "pricing")}${l(MAIN, "Open on Apify", "")}</nav>
</div></header>`;
}
const footer = () => `<footer class="bottom"><div class="wrap">
<p>Career Site Jobs runs on Apify and is made by <a href="${APIFY}">trap_check</a>. Counts are rounded down from our index on ${CHECKED}.</p>
<p>Not affiliated with or endorsed by Workday, Greenhouse, Lever, Ashby, iCIMS, Oracle, Workable, BambooHR, Paylocity, Recruitee or Personio. The tools read the job listings employers publish on their own public careers pages.</p>
</div></footer>`;
const draft = () => (PREVIEW ? `<div class="draft"><div class="wrap">Draft for review, not public yet. Links to apify.com go to the live tools.</div></div>` : "");

function page({ name, title, description, body, current = "", previewTitle }) {
  const canonical = BASE + (name === "index.html" ? "" : name);
  const head = `<title>${esc(PREVIEW && name === "index.html" ? previewTitle : title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}">
<style>${CSS}</style>`;
  const content = `${draft()}${nav(current)}<main><div class="wrap">${body}</div></main>${footer()}`;
  // The artifact wraps its main page in <html>/<head>/<body> itself; every other page is a full document.
  if (PREVIEW && name === "index.html") return `${head}\n<meta name="claude:viewport-fit-sides" content="cover">\n${content}\n`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${head}
</head>
<body>
${content}
</body>
</html>
`;
}

function apiExamples(actor, input) {
  const json = JSON.stringify(input);
  const py = Object.entries(input).map(([k, v]) => `    "${k}": ${JSON.stringify(v).replace(/true/g, "True").replace(/false/g, "False")},`).join("\n");
  return `<div class="grid2">
${code("curl", `curl -X POST "https://api.apify.com/v2/acts/trap_check~${actor}/run-sync-get-dataset-items" \\
  -H "Authorization: Bearer $APIFY_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${json}'`)}
${code("JavaScript (Node 18+)", `const res = await fetch(
  "https://api.apify.com/v2/acts/trap_check~${actor}/run-sync-get-dataset-items",
  {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.APIFY_TOKEN}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(${json}),
  },
);
const jobs = await res.json();
console.log(jobs.length, jobs[0].title);`)}
</div>
${code("Python (pip install apify-client)", `from apify_client import ApifyClient

client = ApifyClient("YOUR_APIFY_TOKEN")
run = client.actor("trap_check/${actor}").call(run_input={
${py}
})
for job in client.dataset(run["defaultDatasetId"]).iterate_items():
    print(job["title"], "|", job["company"], "|", job["location"], "|", job["url"])`)}
<p class="muted">Get a token in Apify Console under Settings, API &amp; Integrations. The call waits for the run and returns the jobs as JSON. Add <code>&amp;format=csv</code> to the URL for CSV.</p>`;
}

// check: "daily check" on pages of job systems read daily, "check" where Workday is included (read every few days).
const FIELDS = (check) => `<div class="table-wrap"><table>
<thead><tr><th>Field</th><th>What it holds</th></tr></thead>
<tbody>
<tr><td><code>title</code>, <code>company</code>, <code>location</code>, <code>country</code></td><td>Job title, employer, location text and two-letter country code</td></tr>
<tr><td><code>workplaceType</code></td><td><code>remote</code>, <code>hybrid</code> or <code>onsite</code> where the employer or the listing says so</td></tr>
<tr><td><code>seniority</code>, <code>department</code>, <code>employmentType</code></td><td>Worked out from the title, and the employer's own department and job type</td></tr>
<tr><td><code>salaryMin</code>, <code>salaryMax</code>, <code>salaryCurrency</code>, <code>salaryPeriod</code>, <code>salary</code></td><td>Posted pay, when the employer publishes it</td></tr>
<tr><td><code>postedAt</code>, <code>firstSeenAt</code></td><td>The employer's posting date, and when our ${check} first found the job</td></tr>
<tr><td><code>url</code></td><td>The job page on the employer's careers site, where people apply</td></tr>
<tr><td><code>sourceAts</code>, <code>companyId</code>, <code>id</code></td><td>Stable ids for de-duplication</td></tr>
<tr><td><code>descriptionText</code>, <code>descriptionHtml</code></td><td>Full description, when you turn descriptions on (no extra charge)</td></tr>
</tbody></table></div>`;

const PRICING = `<div class="table-wrap"><table>
<thead><tr><th>Apify plan</th><th>Per 1,000 jobs</th></tr></thead>
<tbody>
<tr><td>Free</td><td class="num">$3.00</td></tr>
<tr><td>Bronze</td><td class="num">$2.70</td></tr>
<tr><td>Silver</td><td class="num">$2.40</td></tr>
<tr><td>Gold and up</td><td class="num">$2.10</td></tr>
<tr><td>Closed jobs in a daily feed</td><td class="num">$1.00</td></tr>
</tbody></table></div>
<p>Full descriptions cost nothing extra, and each run has a tiny start fee ($0.00005). Apify's free monthly credit covers about 1,600 jobs. Set a maximum charge per run in the run options to cap spend.</p>`;

function home() {
  const systems = ORDER.map((ats) => { const a = ATS[ats]; return `<li><a href="${file(ats)}"><strong>${esc(a.label)}</strong><span>${short(a.jobs)} jobs · ${esc(a.companies)} companies</span></a></li>`; }).join("\n");
  const presets = [
    ["remote-jobs-api", "Remote jobs", "only jobs the employer marks remote"],
    ["internship-jobs-api", "Internships and entry-level jobs", "intern, new-grad and junior roles"],
    ["job-salary-data", "Salary data", "only jobs that publish a pay range"],
    ["company-careers-scraper", "Company careers pages", "every open job at the companies you list"],
    ["nursing-jobs-api", "Nursing jobs", "RN, LPN, LVN and CNA jobs from hospitals"],
  ].map(([id, label, what]) => `<li><a href="${APIFY}/${id}">${esc(label)}</a>: ${esc(what)}.</li>`).join("\n");
  const body = `
<p class="eyebrow">Job postings API</p>
<h1>Every job on 40,000+ company career sites, in one search</h1>
<p class="lead">Career Site Jobs reads the job listings employers post on their own career sites, on Workday, Greenhouse, Lever, iCIMS and 7 more job systems, and checks each company about once a day (Workday every few days). Search 1.8 million+ open jobs by title, location, remote, pay and seniority, or take new and closed jobs as a daily feed. No code needed, or one API call.</p>
<div class="ctas"><a class="btn primary" href="${MAIN}">Try it on Apify</a><a class="btn secondary" href="#api">See the API call</a></div>
<dl class="facts">
<div><dt>Open jobs</dt><dd>1.8M+</dd></div>
<div><dt>Companies</dt><dd>40,000+</dd></div>
<div><dt>Job systems</dt><dd>11</dd></div>
<div><dt>Price</dt><dd>$3 / 1,000</dd></div>
</dl>

<h2 id="systems">Pick a job system</h2>
<p>Each job system has its own page and its own Apify tool with the same data and price. Use the main tool to search all eleven at once.</p>
<ul class="systems">
${systems}
</ul>

<h2>Ready-made searches</h2>
<ul class="presets">
${presets}
</ul>

<h2 id="api">One API call</h2>
<p>This asks for 100 data engineer jobs in the US across all 11 job systems. Every filter in the Apify form works in the API too.</p>
${apiExamples("career-site-jobs", { keywords: ["data engineer"], countries: ["US"], maxResults: 100 })}

<h2>What you get for each job</h2>
${FIELDS("check")}
<p>One real job from the index:</p>
${code("JSON", JSON.stringify(SAMPLES.greenhouse, null, 2))}

<h2>Who uses it</h2>
<div class="grid2">
<div><h3>Job boards and niche job sites</h3><p>Fill a board with direct-from-employer jobs and remove them when they close. Schedule a daily run with <strong>Only jobs new since my last run</strong>.</p></div>
<div><h3>Recruiters and sourcers</h3><p>See who is hiring for the roles you place, the day the job goes up, without LinkedIn reposts.</p></div>
<div><h3>Sales and market research</h3><p>Hiring is a buying signal. Track which companies are hiring for which teams, and where.</p></div>
<div><h3>AI agents</h3><p>Clean, predictable fields. Agents can call the tools through the Apify API or Apify's MCP server.</p></div>
</div>

<h2 id="pricing">Pricing</h2>
${PRICING}

<h2>Questions</h2>
<details><summary>Where does the data come from?</summary><p>From the job listings that employers publish on their own careers pages, on the 11 job systems above. Every company in the index is checked about once a day (Workday every few days); new jobs appear at the next check, and closed jobs are marked when they come down. We respect robots.txt: we only read career sites whose robots.txt allows it, and re-check each site every week. If a company asks crawlers to stay away, its jobs aren't in the index.</p></details>
<details><summary>Do I need a list of companies?</summary><p>No. Over 40,000 companies are already in the index, so a search returns matches from all of them. You can still limit a search to the companies you name, or paste a careers-page link.</p></details>
<details><summary>Does it include LinkedIn or Indeed jobs?</summary><p>No. Only jobs from employers' own career sites, which is where they appear first. For LinkedIn or Indeed postings, use a job-board scraper.</p></details>
<details><summary>Can I get only the new jobs each day?</summary><p>Yes. Turn on <strong>Only jobs new since my last run</strong>, optionally <strong>Also list jobs that closed since my last run</strong>, and schedule a daily run. Set Max jobs above a day's worth of new jobs for your search.</p></details>
<details><summary>How does it compare with other job APIs?</summary><p>See <a href="compare.html">the comparison of career site job APIs on Apify</a>, with each tool's price and stated coverage.</p></details>
`;
  return page({ name: "index.html", title: "Career Site Jobs API: Jobs from 40,000+ Career Sites", previewTitle: "Career Site Jobs",
    description: "Search 1.8M+ open jobs from 40,000+ companies' own career sites on Workday, Greenhouse, Lever, iCIMS and 7 more job systems. Daily feed, API, $3 per 1,000 jobs.", body });
}

function systemPage(ats) {
  const a = ATS[ats];
  const actor = `${ats}-jobs-api`;
  const countries = REGION[ats] ?? ["US"];
  const input = { keywords: [a.quick], ...(countries.length ? { countries } : {}), maxResults: 100 };
  const [feedTask, exportTask] = extraTasks(ats, a);
  const others = ORDER.filter((x) => x !== ats).map((x) => `<a href="${file(x)}">${esc(ATS[x].label)}</a>`).join(" · ");
  const body = `
<p class="crumbs"><a href="index.html">Career Site Jobs</a> / <a href="index.html#systems">Job systems</a> / ${esc(a.label)}</p>
<p class="eyebrow">${esc(a.label)} job postings</p>
<h1>${esc(a.label)} Jobs API</h1>
<p class="lead">Search ${esc(a.jobs)} open jobs from ${esc(a.companies)} companies that hire on ${esc(a.label)} in one go: ${esc(a.who)}, such as ${esc(a.examples.join(", "))}. Each company's ${esc(a.label)} careers site is checked ${cadence(ats) === "daily" ? "about once a day" : "every few days"}.</p>
<div class="ctas"><a class="btn primary" href="${APIFY}/${actor}">Open ${esc(a.label)} Jobs API on Apify</a><a class="btn secondary" href="#api">See the API call</a></div>
<dl class="facts">
<div><dt>Open jobs</dt><dd>${short(a.jobs)}</dd></div>
<div><dt>Companies</dt><dd>${esc(a.companies)}</dd></div>
<div><dt>Checked</dt><dd>${cadence(ats) === "daily" ? "Daily" : "Every few days"}</dd></div>
<div><dt>Price</dt><dd>$3 / 1,000</dd></div>
</dl>

<h2>Is there an official ${esc(a.label)} jobs API?</h2>
<p>Not one that searches across employers. ${esc(a.official)} This tool reads every company's public ${esc(a.label)} listings ${cadence(ats) === "daily" ? "each day" : "every few days"} and puts them in one search, so you don't need a list of companies.</p>

<h2 id="api">Get ${esc(a.label)} jobs with one API call</h2>
<p>This asks for 100 ${esc(a.quick)} jobs${countries.length ? ` in ${countries[0] === "US" ? "the US" : countries[0] === "NL" ? "the Netherlands" : countries.join(", ")}` : ""}. Add filters for location, remote, seniority, pay, posting date or companies, the same as in the Apify form.</p>
${apiExamples(actor, input)}

<h2>What each job looks like</h2>
<p>One real ${esc(a.label)} job from the index (fields are empty when the employer doesn't publish them):</p>
${code("JSON", JSON.stringify(SAMPLES[ats], null, 2))}
<p>${esc(a.salary)}</p>
${FIELDS(cadence(ats) === "daily" ? "daily check" : "check")}

<h2>A daily feed of new and closed ${esc(a.label)} jobs</h2>
<p>For job boards and datasets: each run returns only the jobs first seen since your previous run, plus the ones employers took down, so your copy stays current. The first run returns the newest matching jobs, up to Max jobs.</p>
${code("Input", JSON.stringify({ ...feedTask.input, maxResults: 1000 }, null, 2))}
<p>Ready to run: <a href="${APIFY}/${actor}/examples/${feedTask.name}">${esc(feedTask.title)}</a>. Schedule it daily in Apify (Schedules tab) and send the results to Google Sheets, a webhook or your own database.</p>

<h2>Every open job at one company</h2>
<p>Name the company, or paste its ${esc(a.label)} careers-page link, and leave the keywords empty.</p>
${code("Input", JSON.stringify(exportTask.input, null, 2))}
<p>Ready to run: <a href="${APIFY}/${actor}/examples/${exportTask.name}">${esc(exportTask.title)}</a>.</p>

<h2>Pricing</h2>
${PRICING}

<h2>Questions</h2>
<details><summary>How do I get all ${esc(a.label)} jobs without a list of companies?</summary><p>Search here. ${esc(a.companies)} companies that hire on ${esc(a.label)} are already indexed and checked ${cadence(ats)}, so a search like <code>${esc(a.quick)}</code> returns matches from all of them at once.</p></details>
<details><summary>How fresh are the jobs?</summary><p>Every company is checked ${cadence(ats) === "daily" ? "about once every 24 hours" : "every few days"}. <code>firstSeenAt</code> tells you when we first found each job, and closed jobs are marked when they come down.</p></details>
<details><summary>Does it include LinkedIn or Indeed jobs?</summary><p>No. Only jobs from employers' own ${esc(a.label)} career sites, where they appear first and disappear when filled.</p></details>
<details><summary>Can I search other job systems too?</summary><p>Yes. <a href="${MAIN}">Career Site Jobs API</a> searches all 11 job systems at once, with the same data and price.</p></details>

<h2>Other job systems</h2>
<p>${others}</p>
`;
  const seoTitle = `${a.label} Jobs API: Search ${short(a.jobs)} ${a.label} Job Listings`;
  return page({ name: file(ats), title: seoTitle.length <= 60 ? seoTitle : `${a.label} Jobs API: Search ${short(a.jobs)} Job Listings`,
    description: `Get every ${a.label} job posting as JSON or CSV: ${a.jobs} open jobs from ${a.companies} companies, checked ${cadence(ats)}, no company list needed. API examples in curl, Python and JavaScript.`.slice(0, 160),
    body, current: "systems" });
}

function comparePage() {
  const per1k = (usd) => (usd == null ? "–" : `$${(usd * 1000).toFixed(2)}`);
  const perRun = (usd) => (usd == null ? "–" : `$${usd < 0.001 ? usd.toFixed(5) : usd.toFixed(2)}`);
  const claim = {
    "trap_check~career-site-jobs": "1.8M+ open jobs from 40,000+ companies on 11 job systems (our own count, rounded down)",
    "fantastic-jobs~career-site-job-listing-api": "275k+ company career sites on 58 ATS platforms, with AI and LinkedIn company data",
    "fantastic-jobs~career-site-job-listing-feed": "Same data as their API, delivered as a feed",
    "jobo.world~ats-jobs-api": "7 million+ live jobs on 200+ ATS platforms",
    "jtpalms~ats-jobs-index": "17,000+ company career sites, indexed twice a day",
  };
  const rows = COMPETITORS.map((c) => {
    const ev = c.events ?? {};
    const item = ev["job"] ?? ev["apify-default-dataset-item"];
    const ours = c.id === "trap_check~career-site-jobs";
    return `<tr${ours ? ' class="ours"' : ""}><td><a href="${esc(c.url)}"${ours ? "" : ' rel="nofollow"'}>${esc(c.title)}</a><br><span class="muted">${esc(c.id.split("~")[0])}${ours ? " (ours)" : ""}</span></td><td>${esc(claim[c.id] ?? "")}</td><td class="num">${per1k(item?.usd)}${ours ? "<br><span class=\"muted\">$2.10 on Gold</span>" : ""}</td><td class="num">${perRun(ev["apify-actor-start"]?.usd)}</td></tr>`;
  }).join("\n");
  const body = `
<p class="crumbs"><a href="index.html">Career Site Jobs</a> / Compare</p>
<h1>Career site job APIs on Apify, compared</h1>
<p class="lead">Several Apify tools sell job postings taken from company career sites. This table shows each one's price and the coverage it states on its Apify listing, checked on ${CHECKED}. We make Career Site Jobs, so the choice of tools and the advice below are ours; the coverage numbers are each tool's own claim and we haven't verified them.</p>
<div class="table-wrap"><table>
<thead><tr><th>Tool</th><th>Coverage, as the listing states it</th><th>Per 1,000 jobs (free plan)</th><th>Per run</th></tr></thead>
<tbody>
${rows}
</tbody></table></div>
<p class="muted">Prices are Apify free-plan prices from each listing's pricing on ${CHECKED}. Paid Apify plans can be cheaper. Check each listing for current prices.</p>

<h2>How to choose</h2>
<ul>
<li><strong>Widest coverage, or company data from LinkedIn:</strong> the fantastic-jobs and jobo.world listings state the largest coverage.</li>
<li><strong>Lowest price per job for the big job systems, with a daily new and closed feed:</strong> Career Site Jobs, at $3.00 per 1,000 on the free plan and $2.10 on Gold.</li>
<li><strong>One job system only:</strong> our <a href="index.html#systems">single-system tools</a> have the same data and price, with a page each.</li>
<li><strong>LinkedIn or Indeed postings:</strong> none of these. Use a job-board scraper.</li>
</ul>
<p>Most of these tools let you run a small search first. Try two on the same query and compare the jobs you get back.</p>
`;
  return page({ name: "compare.html", title: "Career Site Job APIs on Apify Compared (Dec 2026)",
    description: "Price and stated coverage of the career site job APIs on Apify: Career Site Jobs, fantastic.jobs, jobo.world and more, checked December 2026.", body, current: "compare" });
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const pages = [["index.html", home()], ...ORDER.map((ats) => [file(ats), systemPage(ats)]), ["compare.html", comparePage()]];
for (const [name, html] of pages) writeFileSync(join(OUT, name), html);
if (!PREVIEW) {
  writeFileSync(join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([n]) => `  <url><loc>${BASE}${n === "index.html" ? "" : n}</loc></url>`).join("\n")}\n</urlset>\n`);
  writeFileSync(join(OUT, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${BASE}sitemap.xml\n`);
  writeFileSync(join(OUT, ".nojekyll"), ""); // serve the files as they are, no Jekyll processing
  writeFileSync(join(OUT, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);
}
console.log(`wrote ${pages.length} pages to ${OUT}`);
