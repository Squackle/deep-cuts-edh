// Assemble the title screen around the existing controls and battlefield selector.
import {mountTitleAmbience} from "./title-ambience.mjs";
export function createTitleMenu({title, campaignBar, openBattlefields, orders}) {
 const cover=title.querySelector(".title-card");
 const footer=title.querySelector(".title-foot");
 let dialog=document.getElementById("battlefieldDialog");
 if(!dialog){
  dialog=document.createElement("dialog");
  dialog.id="battlefieldDialog";
  dialog.className="field-dialog illustrated-dialog";
  dialog.setAttribute("aria-labelledby","field-dialog-title");
  dialog.innerHTML='<header class="dialog-head"><h2 id="field-dialog-title">Gauntlet setup</h2><button type="button">Done</button></header>';
  title.after(dialog);
 }
 const done=dialog.querySelector(".dialog-head button");
 if(done&&!done.dataset.bound){done.dataset.bound="1";done.addEventListener("click",()=>dialog.close());}
 const mapChoices=title.querySelector(".title-maps")||dialog.querySelector(".title-maps");
 mapChoices?.querySelector(".title-head")?.remove();
 if(mapChoices&&mapChoices.parentElement!==dialog)dialog.append(mapChoices);

 let dispatch=cover.querySelector(".field-orders");
 if(!dispatch){
  dispatch=document.createElement("section");
  dispatch.className="field-orders";
  dispatch.setAttribute("aria-labelledby","field-orders-title");
  dispatch.innerHTML='<div class="field-orders-heading"><div><span class="field-orders-label">Gauntlet setup</span><h3 id="field-orders-title"></h3></div><button type="button" class="field-orders-change">Change</button></div><p class="field-conditions"></p>';
  cover.insertBefore(dispatch,footer);
 }
 const name=dispatch.querySelector("h3"),conditions=dispatch.querySelector(".field-conditions");
 const change=dispatch.querySelector(".field-orders-change");
 if(change&&!change.dataset.bound){
  change.dataset.bound="1";
  change.setAttribute("aria-label","Change battlefield and difficulty");
  change.addEventListener("click",openBattlefields);
 }
 if(campaignBar&&campaignBar.parentElement!==dispatch)dispatch.append(campaignBar);
 const reset=title.querySelector("#resetGameProgress");
 if(reset&&reset.parentElement!==footer)footer.append(reset);
 const tag=title.querySelector(".title-tag");
 const finalTag="Defend the roads of five realms. Build towers, lead a commander, and grow your spellbook.";
 if(tag&&tag.textContent!==finalTag)tag.textContent=finalTag;
 title.classList.add("illustrated-title");
 mountTitleAmbience(title);

 function render(){
  const current=orders();
  name.textContent=current.name;
  conditions.textContent=current.difficulty+" · "+current.season+(current.onslaught?" · Onslaught":"")+(current.omens?" · "+current.omens+(current.omens>1?" Omens":" Omen"):"");
 }

 function revealSelected(){
  dialog.querySelector(".map-card[aria-pressed=true]")?.scrollIntoView({block:"nearest",inline:"center"});
 }

 return {dialog,render,revealSelected};
}
