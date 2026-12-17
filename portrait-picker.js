/* Profile portrait picker: every rescued commander, as art tiles.
 * The page ships the five case-file commanders as plain radio buttons so the
 * forms work before (or without) this script. Once /api/portraits answers,
 * every Weekly Rescue commander is added too. Built with DOM nodes only. */
const artUrl=name=>"https://api.scryfall.com/cards/named?exact="+encodeURIComponent(name)+"&format=image&version=art_crop";
const shortName=name=>String(name).split(",")[0];
const SEARCH_AFTER=8;
let listPromise=null;

function loadList(){
 if(!listPromise)listPromise=fetch("/api/portraits",{headers:{Accept:"application/json"}})
  .then(r=>r.ok?r.json():null)
  .then(d=>Array.isArray(d?.portraits)?d.portraits.filter(p=>typeof p?.name==="string"&&p.name):null)
  .catch(()=>null);
 return listPromise;
}
function label(p){
 if(p.source==="weekly"&&/^\d{4}-(\d\d)-(\d\d)$/.test(p.date||"")){const [,m,d]=p.date.split("-");return "Weekly "+m+"/"+d}
 if(p.source==="case")return "Case file";
 return "Rescued";
}
function option(p,checked=false){
 const tile=document.createElement("label");tile.className="portrait-option";tile.dataset.name=p.name.toLowerCase();
 const input=document.createElement("input");input.type="radio";input.name="avatar";input.value=p.name;input.checked=checked;input.defaultChecked=checked;
 const art=document.createElement("span");art.className="portrait-option-art";
 const img=document.createElement("img");img.src=artUrl(p.name);img.alt="";img.loading="lazy";img.decoding="async";
 img.addEventListener("error",()=>img.remove(),{once:true});art.append(img);
 const name=document.createElement("span");name.className="portrait-option-name";name.textContent=shortName(p.name);
 const tag=document.createElement("small");tag.className="portrait-option-tag";tag.textContent=label(p);
 tile.title=p.name;tile.append(input,art,name,tag);
 return tile;
}
const radios=form=>[...form.querySelectorAll('input[type="radio"][name="avatar"]')];
function picker(form){return form.querySelector("[data-portrait-picker]")}
function countText(box){
 const n=radios(box.closest("form")).length,out=box.querySelector("[data-portrait-count]");
 if(out)out.textContent=n+" rescued commander"+(n===1?"":"s");
 const search=box.querySelector(".portrait-search");if(search)search.hidden=n<=SEARCH_AFTER;
}
// Makes sure a saved portrait can always be shown as selected, even if it is
// not (yet) in the loaded list.
export function selectPortrait(form,name){
 const box=form&&picker(form);if(!box||!name)return;
 let input=radios(form).find(r=>r.value===name);
 if(!input){const tile=option({name,source:""});box.querySelector(".portrait-options").prepend(tile);input=tile.querySelector("input");countText(box)}
 input.checked=true;
}
function filter(box,query){
 const q=query.trim().toLowerCase();
 for(const tile of box.querySelectorAll(".portrait-option"))
  tile.hidden=!!q&&!tile.dataset.name.includes(q)&&!tile.querySelector("input").checked;
}
export async function setupPortraitPicker(form){
 const box=form&&picker(form);if(!box)return;
 const search=box.querySelector(".portrait-search");
 search?.addEventListener("input",()=>filter(box,search.value));
 // Keep the chosen tile in view when the list scrolls.
 form.addEventListener("change",e=>{if(e.target?.name==="avatar")e.target.closest(".portrait-option")?.scrollIntoView({block:"nearest",inline:"nearest"})});
 const list=await loadList();
 if(!list?.length){countText(box);return}
 const current=form.elements.avatar?.value||"";
 const grid=box.querySelector(".portrait-options"),known=new Set(list.map(p=>p.name));
 const keep=radios(form).filter(r=>!known.has(r.value)).map(r=>r.closest(".portrait-option"));
 grid.replaceChildren(...list.map(p=>option(p,p.name===current)),...keep);
 if(current)selectPortrait(form,current);
 countText(box);
 if(search?.value)filter(box,search.value);
}
