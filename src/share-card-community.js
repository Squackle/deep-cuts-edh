/* Public D1 reads for community Case File Cards. Shared by the image routes
 * (/share/decks, /share/challenges) and the /community social-preview tags. */
import {deckCardModel,challengeCardModel,DECK_ID,CHALLENGE_ID} from './share-card.js';
import {publicChallenge,isOpenChallenge} from './featured-case.js';

export async function loadDeckCard(id,env){
 if(!DECK_ID.test(String(id||'')))return null;
 const d=await env.DB.prepare("SELECT d.id,d.title,d.commander,d.version,p.handle FROM community_decks d JOIN community_profiles p ON p.id=d.owner_id WHERE d.id=?").bind(id).first();
 return d?{model:deckCardModel(d),artName:d.commander}:null;
}

export async function loadChallengeCard(id,env){
 if(!CHALLENGE_ID.test(String(id||'')))return null;
 const row=await env.DB.prepare("SELECT ch.id,ch.title,ch.commander,ch.format,ch.opens_at,ch.closes_at,(SELECT COUNT(*) FROM community_entries e WHERE e.challenge_id=ch.id) entrants FROM community_challenges ch WHERE ch.id=? AND ch.status='active'").bind(id).first();
 if(!row)return null;
 const ch=publicChallenge(row);
 return {model:challengeCardModel(ch,{entrants:row.entrants}),artName:isOpenChallenge(ch)?null:ch.commander};
}
