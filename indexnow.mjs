#!/usr/bin/env node
// Tell the IndexNow search engines (Bing, Yandex, Seznam, Naver...) about the site's pages after a change.
// Google doesn't use IndexNow; it finds pages through links and Search Console.
// Usage: node indexnow.mjs [page.html ...]   (no arguments: every page in docs/sitemap.xml)
import { readFileSync } from "node:fs";
import { DEFAULT_BASE as BASE, INDEXNOW_KEY as KEY } from "./config.mjs";

const all = [...readFileSync(new URL("docs/sitemap.xml", import.meta.url), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const urlList = process.argv.length > 2 ? process.argv.slice(2).map((p) => BASE + p.replace(/^\//, "").replace(/^index\.html$/, "")) : all;
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(BASE).host, key: KEY, keyLocation: `${BASE}${KEY}.txt`, urlList }),
});
console.log(res.status, res.statusText, (await res.text()).slice(0, 300) || "(empty body)", `- ${urlList.length} URLs`);
