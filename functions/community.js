/* /community?deck=<id> and /community?challenge=<id>: swap the generic social
 * preview tags for the deck's or challenge's Case File Card (issue #65).
 * Any other request, lookup failure or unknown id serves the page unchanged. */
import {loadDeckCard,loadChallengeCard} from '../src/share-card-community.js';
import {shareMetaTags} from '../src/share-card.js';

export async function socialModel(url,env){
 const deck=url.searchParams.get('deck'),challenge=url.searchParams.get('challenge');
 if(deck)return (await loadDeckCard(deck,env))?.model||null;
 if(challenge)return (await loadChallengeCard(challenge,env))?.model||null;
 return null;
}

export async function onRequestGet({request,env,next}){
 const res=await next();
 const url=new URL(request.url);
 if(!res.ok||typeof HTMLRewriter==='undefined'||!env?.DB||!(url.searchParams.has('deck')||url.searchParams.has('challenge')))return res;
 let model=null;
 try{model=await socialModel(url,env)}catch(error){console.warn('Community share preview skipped',String(error?.message||error))}
 if(!model)return res;
 const title=`${model.title} | Deep Cuts EDH`;
 const description=`${model.subtitle}. ${model.blurb}`;
 return new HTMLRewriter()
  .on('meta[property^="og:"],meta[name^="twitter:"]',{element(e){e.remove()}})
  .on('head',{element(e){e.append(shareMetaTags(model,{title,description}),{html:true})}})
  .transform(res);
}
