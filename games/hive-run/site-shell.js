/* Hive Run plays in a same-origin frame under the shared site header.
 * When the game enters Game Only, line the frame up with the screen and
 * hold the outer page still; layout only, never touches game state. */
(()=>{'use strict';
 const frame=document.querySelector('.hive-run-site-stage iframe');
 if(!frame)return;
 const root=document.documentElement;
 let observer=null;
 const sync=inner=>{
  const on=inner.classList.contains('game-only');
  if(on===root.classList.contains('hive-run-game-only'))return;
  root.classList.toggle('hive-run-game-only',on);
  if(on)frame.scrollIntoView({block:'start',behavior:'instant'});
 };
 frame.addEventListener('load',()=>{
  observer?.disconnect();
  let inner;
  try{inner=frame.contentDocument?.documentElement}catch{return}
  if(!inner)return;
  observer=new MutationObserver(()=>sync(inner));
  observer.observe(inner,{attributes:true,attributeFilter:['class']});
  sync(inner);
 });
})();
