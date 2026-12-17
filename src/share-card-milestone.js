/* Verified-milestone Case File Cards (issue #65, Investigator Passport #64).
 *
 * Sharing is opt-in: a card exists only after the signed-in owner asks for a
 * share link for one milestone. The link carries a signed token
 *   <profile id>.<track id>.<tier>.<signature>
 * so nobody can make a card for someone else or for a tier the owner never
 * shared. No database row is written, so there is no schema change.
 *
 * Every card request re-checks the tier against the owner's stored records
 * (the same read-only counts as their passport). If the records no longer reach
 * that tier, or the profile is gone, the card is a 404: no forged or stale
 * achievement can be shown.
 */
import {send,fail} from './community-core.js';
import {passportRecords} from './passport-records.js';
import {VERIFIED_TRACKS,verifiedMilestones} from '../passport-milestones.js';
import {milestoneCardModel,MILESTONE_TOKEN,HANDLE} from './share-card.js';

const encoder=new TextEncoder();
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');

/* Signing key. A dedicated SHARE_CARD_SECRET is preferred; otherwise a
 * separate sub-key is derived from the existing KOFI_EMAIL_HASH_SECRET with
 * its own label, so no new Cloudflare setting is required and the original
 * secret is never used directly for share links. No secret: sharing is off. */
export async function shareKey(env){
 const own=typeof env?.SHARE_CARD_SECRET==='string'&&env.SHARE_CARD_SECRET.length>=32?env.SHARE_CARD_SECRET:null;
 let raw;
 if(own)raw=encoder.encode(own);
 else if(typeof env?.KOFI_EMAIL_HASH_SECRET==='string'&&env.KOFI_EMAIL_HASH_SECRET.length>=16){
  const parent=await crypto.subtle.importKey('raw',encoder.encode(env.KOFI_EMAIL_HASH_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  raw=new Uint8Array(await crypto.subtle.sign('HMAC',parent,encoder.encode('deep-cuts-share-card-key:v1')));
 }else return null;
 return crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}

const message=(id,track,tier)=>encoder.encode(`deep-cuts-milestone-card:v1:${id}:${track}:${tier}`);

export async function signMilestone(key,id,track,tier){
 const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,message(id,track,tier))).slice(0,16);
 return `${id}.${track}.${tier}.${b64url(sig)}`;
}

/* Returns {id, track, tier} for a well-formed token with a valid signature,
 * else null. Checked before any database read. */
export async function verifyMilestoneToken(key,token){
 if(!key||!MILESTONE_TOKEN.test(String(token||'')))return null;
 const [id,track,tierText,sig]=token.split('.');
 const tier=Number(tierText);
 const def=VERIFIED_TRACKS.find(t=>t.id===track);
 if(!def||tier<1||tier>def.tiers.length)return null;
 const expected=(await signMilestone(key,id,track,tier)).split('.')[3];
 // Constant-time comparison of equal-length strings.
 let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^sig.charCodeAt(i);
 return diff===0&&sig.length===expected.length?{id,track,tier}:null;
}

function cardFor(handle,token,milestone,tier){
 const def=VERIFIED_TRACKS.find(t=>t.id===milestone.id);
 return milestoneCardModel({handle,token,track:{title:def.title,unit:def.unit},tierIndex:tier,tiers:def.tiers.length,threshold:def.tiers[tier-1]});
}

/* GET /api/community?action=milestone_share&track=<id> for the signed-in
 * owner `me`. Shares the highest tier their records reach right now. */
export async function milestoneShare(me,trackId,db,env){
 const def=VERIFIED_TRACKS.find(t=>t.id===trackId);
 if(!def)return fail('Unknown milestone.',400);
 if(!HANDLE.test(String(me?.handle||''))||!/^[a-f0-9]{32}$/.test(String(me?.id||'')))return fail('This profile cannot share milestones.',400);
 const key=await shareKey(env);
 if(!key)return fail('Milestone sharing is not available right now.',503);
 const milestone=verifiedMilestones(await passportRecords(db,me.id))?.find(m=>m.id===def.id);
 if(!milestone)return fail('Your verified records are temporarily unavailable.',503);
 if(!milestone.tierIndex)return fail('Reach the first tier of this milestone before sharing it.',409);
 const token=await signMilestone(key,me.id,def.id,milestone.tierIndex);
 const model=cardFor(me.handle,token,milestone,milestone.tierIndex);
 return send({share:{url:model.url,imagePath:model.imagePath,pngPath:model.pngPath,title:model.title,subtitle:model.subtitle,alt:model.alt,kind:model.kind,file:`deep-cuts-milestone-${def.id}-${milestone.tierIndex}`}});
}

/* Loader for /share/milestones/<token> and the /community social preview. */
export async function loadMilestoneCard(token,env){
 if(!MILESTONE_TOKEN.test(String(token||'')))return null;
 const key=await shareKey(env);
 if(!key)throw Error('Milestone share key unavailable');
 const claim=await verifyMilestoneToken(key,token);
 if(!claim)return null;
 const profile=await env.DB.prepare('SELECT id,handle FROM community_profiles WHERE id=?').bind(claim.id).first();
 if(!profile||!HANDLE.test(String(profile.handle||'')))return null;
 const milestone=verifiedMilestones(await passportRecords(env.DB,profile.id))?.find(m=>m.id===claim.track);
 if(!milestone)throw Error('Verified records unavailable');
 // The owner's records must still reach the shared tier.
 if(milestone.tierIndex<claim.tier)return null;
 return {model:cardFor(profile.handle,token,milestone,claim.tier),artName:null};
}
