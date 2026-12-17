/** Public list of profile portraits: every rescued commander. No user data. */
import {rescuedPortraits} from '../../src/rescued-portraits.js';
export async function onRequestGet(){
 const {portraits,unavailable}=await rescuedPortraits();
 return new Response(JSON.stringify({portraits,complete:!unavailable}),{headers:{
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':unavailable?'no-store':'public, max-age=600',
  'X-Content-Type-Options':'nosniff'
 }});
}
