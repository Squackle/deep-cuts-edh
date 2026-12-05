import test from "node:test";
import assert from "node:assert/strict";
import {chicagoDay,latestWeekly,expectedWeekly,accessGuarded,OWNER_PATHS} from "../scripts/production-health.mjs";
test("puzzle day follows Chicago midnight like the site",()=>{
 assert.equal(chicagoDay(new Date("2026-12-01T05:59:00Z")),"2026-11-30");
 assert.equal(chicagoDay(new Date("2026-12-01T06:01:00Z")),"2026-12-01");
 assert.equal(chicagoDay(new Date("2026-07-01T05:01:00Z")),"2026-07-01");
});
test("latest weekly report date comes from the weekly sitemap",()=>{
 const xml='<urlset><url><loc>https://x/rescues/2026-11-20</loc></url><url><loc>https://x/rescues/2026-11-27</loc></url></urlset>';
 assert.equal(latestWeekly(xml),"2026-11-27");
 assert.equal(latestWeekly("<urlset></urlset>"),null);
});
test("owner pages count as protected only when redirected to Cloudflare Access",()=>{
 assert.equal(accessGuarded(302,"https://muddy-field-8281.cloudflareaccess.com/cdn-cgi/access/login/x"),true);
 assert.equal(accessGuarded(200,null),false);
 assert.equal(accessGuarded(302,"https://evil.example/cloudflareaccess.com/"),false);
 assert.ok(OWNER_PATHS.includes("/member-operations.html")&&OWNER_PATHS.includes("/api/kofi-diagnostics"));
});

test("weekly check expects this Friday's report once its window closes",()=>{
 assert.equal(expectedWeekly(new Date("2026-12-04T19:00:00Z")),"2026-11-27","still inside Friday retries");
 assert.equal(expectedWeekly(new Date("2026-12-04T20:10:00Z")),"2026-12-04");
 assert.equal(expectedWeekly(new Date("2026-12-05T06:40:00Z")),"2026-12-04");
 assert.equal(expectedWeekly(new Date("2026-12-10T06:40:00Z")),"2026-12-04");
 assert.equal(expectedWeekly(new Date("2026-12-11T06:40:00Z")),"2026-12-04");
});
