// Guard for the staged CSP work in issue #87: a future script-src allowlist
// is built from these origins, so a new third-party script origin should be a
// deliberate, reviewed change (update this list and docs/CSP-TRUSTED-TYPES.md).
import test from "node:test";
import assert from "node:assert/strict";
import {inventory} from "../scripts/csp-inventory.mjs";

const REVIEWED_SCRIPT_ORIGINS=[
 "https://challenges.cloudflare.com",      // Cloudflare Turnstile (feedback, nominations, profile)
 "https://pagead2.googlesyndication.com",  // Google AdSense publisher tag
 "https://www.googletagmanager.com"        // GA4 loader (site-analytics.js)
];

test("browser-facing scripts load only from reviewed third-party origins",()=>{
 const found=inventory().scriptOrigins.map(x=>x.key);
 const unreviewed=found.filter(o=>!REVIEWED_SCRIPT_ORIGINS.includes(o));
 assert.deepEqual(unreviewed,[],"New script origin(s) need CSP review: "+unreviewed.join(", "));
});

test("inventory reports the inline code a strict script-src would block",()=>{
 const r=inventory();
 assert.ok(r.filesScanned>100);
 assert.ok(r.inlineScripts.includes("index.html"),"homepage dc-js bootstrap is listed");
 assert.ok(Array.isArray(r.inlineHandlers)&&Array.isArray(r.htmlSinks.files));
 assert.ok(!r.htmlSinks.files.some(x=>/(?:^|\/)tests\//.test(x.file)),"test files are not counted as page code");
});
