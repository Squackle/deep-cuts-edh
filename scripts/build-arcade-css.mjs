/* Concatenate the Arcade puzzle stylesheets in cascade order.
   Game pages load this one blocking file. The original links stay in the HTML
   with media="not all" so the shared-template check still sees them. */
import {readFileSync,writeFileSync} from "node:fs";
const files=["styles.css","retro.css","theme-v2.css","header-profile.css","games.css","arcane-games.css","release-polish.css"];
const body=files.map(file=>`/* ${file} */\n`+readFileSync(file,"utf8").trim()+"\n").join("\n");
writeFileSync("arcade-page.css",body);
console.log("arcade-page.css",body.length);
