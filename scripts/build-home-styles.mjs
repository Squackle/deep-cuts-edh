// Rebuild home-styles.css, the homepage's single stylesheet, from its sources.
// Run after editing any of them: node scripts/build-home-styles.mjs
import {readFileSync,writeFileSync} from 'node:fs';
export const HOME_STYLE_SOURCES=['styles.css','retro.css','theme-v2.css','header-profile.css','release-polish.css','home-hub.css','rescue-subscribe.css','feedback.css','home-stability.css','site-presence.css'];
const header=`/* Deep Cuts EDH homepage-only critical stylesheet bundle.
 * Built by scripts/build-home-styles.mjs from the sources below, in cascade
 * order. Edit the sources, then rebuild. Other site pages load the originals.
 */
`;
export function buildHomeStyles(read=name=>readFileSync(name,'utf8')){
 return header+HOME_STYLE_SOURCES.map(name=>'/* SOURCE: '+name+' */\n'+read(name).trim()+'\n').join('\n');
}
if(import.meta.url===`file://${process.argv[1]}`){writeFileSync('home-styles.css',buildHomeStyles());console.log('home-styles.css rebuilt')}
