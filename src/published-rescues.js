/* Published Rescue Report archive shared by the nominations page.
 * Source of truth: the homepage archive nav ("Published Commander rescue
 * reports") in index.html, the same list the public RSS feed uses. It holds
 * the original case files (/reports/...) and every Weekly Rescue (/rescues/date). */
import {extractPublishedRescueReports} from './rescue-report-feed.js';

export const COUNT_PLACEHOLDER='<span id="rescuePublishedCount"></span>';
const escapeHtml=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const reportCount=n=>n+(n===1?' report':' reports')+' ↗';

// Original case files have a Community Evidence Board ("Findings"); weeklies do not.
const findingsSlug=path=>/^\/reports\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path)?.[1]||null;

export function publishedListHtml(reports){
 return reports.map(({title,path})=>{
  const slug=findingsSlug(path);
  return '<li class="rescue-published-item"><a class="rescue-published-link" href="'+escapeHtml(path)+'">'+escapeHtml(title)+'</a>'+
   '<span class="rescue-published-status">Published</span>'+
   (slug?'<a class="rescue-published-finding-link" href="/community?case='+encodeURIComponent(slug)+'&amp;evidence=1">Findings ↗</a>':'')+
   '</li>';
 }).join('');
}

// Rewrites the "Browse published rescues" disclosure in nominations.html so the
// count and list match the homepage archive. Returns the page unchanged when
// either marker is missing or the archive cannot be read.
export function applyPublishedRescues(nominationsHtml,homeHtml){
 if(typeof nominationsHtml!=='string'||!nominationsHtml.includes(COUNT_PLACEHOLDER))return nominationsHtml;
 const listPattern=/(<ul id="rescuePublishedList" class="rescue-published-list">)[\s\S]*?(<\/ul>)/;
 if(!listPattern.test(nominationsHtml))return nominationsHtml;
 let reports;
 try{reports=extractPublishedRescueReports(homeHtml)}catch{return nominationsHtml}
 return nominationsHtml
  .replace(COUNT_PLACEHOLDER,'<span id="rescuePublishedCount">'+reportCount(reports.length)+'</span>')
  .replace(listPattern,(m,open,close)=>open+publishedListHtml(reports)+close);
}
