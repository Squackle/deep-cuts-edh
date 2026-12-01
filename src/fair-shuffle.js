/* Unbiased Fisher–Yates. Rejection sampling keeps the full 32-bit word,
   so the low bits of an LCG are not used as the swap index. */
function mix32(seed){
 let a=seed>>>0;
 return ()=>{
  a=(a+0x9E3779B9)>>>0;
  let t=a;
  t=Math.imul(t^(t>>>16),0x21f0aaad);
  t=Math.imul(t^(t>>>15),0x735a2d97);
  return (t^(t>>>15))>>>0;
 };
}
export function shuffleFair(values,seed){
 const a=[...values];
 const next=mix32(seed>>>0);
 for(let i=a.length-1;i>0;i--){
  const limit=0x100000000-(0x100000000%(i+1));
  let roll;
  do{roll=next()}while(roll>=limit);
  const j=roll%(i+1);
  [a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
