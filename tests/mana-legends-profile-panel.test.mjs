import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../profile.html", import.meta.url), "utf8");
const panel = page.match(/<section[^>]*id="manaLegendsLab"[\s\S]*?<\/section>/)?.[0] || "";

test("My Profile links to the Mana Legends Game Lab preview without importing anything", () => {
 assert.ok(panel, "profile.html has a Mana Legends panel");
 assert.match(panel, /href="https:\/\/deep-cuts-game-lab\.pages\.dev\/mana-legends\/"/);
 assert.match(panel, /target="_blank" rel="noopener noreferrer"/);
 assert.match(panel, /GAME LAB PREVIEW/);
 assert.match(panel, /unranked/);
 assert.match(panel, /nothing from it is linked to or written to this profile/);
 assert.doesNotMatch(panel, /<script|data-ml-|fetch\(/, "the panel is a static link, with no script or data hooks");
});
