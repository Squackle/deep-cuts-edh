// ARCHEMANCY sound: an original orchestral-style score and sound effects, synthesized with Web Audio. Recorded CC0 hits, coins and page sounds (sfx-samples.mjs) are layered under the synth effects.
// Starts only after a tap (browsers require it). Sound effects, music and voices each have their own switch, saved per
// browser: turning effects off keeps the music, and turning music off keeps the effects.
//
// Music follows the game (see pickMood): a title theme on the menu, a light theme while you build, battle drums
// during a wave (more layers join at waves 10 and 20), a heavier boss theme while a boss is on the road, and
// silence under the victory or defeat fanfare. Themes change on the next bar line with a short crossfade, and each
// theme picks up where it left off, so the build theme between waves does not restart from the top every time.
import {createSampler} from './sfx-samples.mjs';
const KEY="archemancy.sound.v1";
const NOTE={C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11};
export const hz=m=>440*2**((m-69)/12);
export function midi(name){const m=/^([A-G](?:#|b)?)(-?\d)$/.exec(name);if(!m)throw new Error("Bad note "+name);return NOTE[m[1]]+12*(+m[2]+1);}
// "Dm" → [D3,F3,A3]; "Bb" → [Bb2,D3,F3]. Roots sit between A2 and G#3.
export function chord(name){const m=/^([A-G](?:#|b)?)(m?)$/.exec(name);if(!m)throw new Error("Bad chord "+name);let r=NOTE[m[1]]+48;if(r>56)r-=12;return [r,r+(m[2]?3:4),r+7];}
// "A4:1.5 D5:.5 r:1" → [{m,beat,len}] with beats counted from the start of the line.
export function line(text){let beat=0;const out=[];for(const tok of text.trim().split(/\s+/)){const [n,l]=tok.split(":"),len=+l;if(!(len>0))throw new Error("Bad length "+tok);if(n!=="r")out.push({m:midi(n),beat,len});beat+=len;}out.total=beat;return out;}

// Original themes (composed for ARCHEMANCY). Each has 8 bars of 4 beats per section; melodies are one bar per string.
// A theme loops through `form`, 8 bars per pass, so a full cycle runs 32 bars (well over a minute) before it repeats:
//  A = the main tune, B = a second, slower tune over the same chords, air = no tune at all (just the bed, so the ear
//  gets a rest), alt = the main tune again on a different, softer instrument an octave down.
// Layers with `from` only play at that battle intensity or above. harmony/counter/cello fill out the middle and low end.
// The music instruments (w*) are darker and softer than the effect instruments, so the score sits behind the game.
export const THEMES={
 menu:{name:"The Spellbook Opens",bpm:72,chords:["Dm","Bb","F","C","Dm","Bb","Gm","A"],form:["A","air","B","alt"],
  lead:"whorn",alt:"wflute",
  melody:["A4:1.5 D5:.5 E5:1 F5:1","D5:2 r:1 C5:.5 Bb4:.5","A4:1.5 C5:.5 F5:1 E5:.5 D5:.5","E5:3 r:1","A4:1.5 D5:.5 E5:1 F5:1","G5:1.5 F5:.5 D5:1 Bb4:1","C5:1 D5:1 Bb4:1 G4:1","A4:2 E4:1 C#5:1"],
  melodyB:["F5:2 E5:1 D5:1","D5:3 F5:1","C5:2 A4:1 C5:1","G4:3 r:1","A4:2 D5:1 E5:1","F5:2 D5:2","Bb4:2 D5:1 C5:1","E5:2 C#5:1 A4:1"],
  layers:[{part:"pad",inst:"wpad",vol:.07},{part:"arp",inst:"wharp",vol:.07,step:1},{part:"bass",inst:"wbass",vol:.11,beats:[0]},{part:"drum",inst:"timp",vol:.1,hits:{0:[0]}},{part:"harmony",inst:"wpad",vol:.03},{part:"cello",inst:"wpad",vol:.045}]},
 calm:{name:"Between the Waves",bpm:84,chords:["F","C","Dm","Bb","F","C","Bb","C"],form:["A","B","air","alt"],
  lead:"wflute",alt:"whorn",
  melody:["C5:1 F5:1 G5:.5 A5:.5 G5:1","E5:2 C5:1 r:1","D5:1 F5:1 A5:1 G5:.5 F5:.5","D5:3 r:1","C5:1 F5:1 G5:.5 A5:.5 Bb5:1","G5:2 E5:1 C5:1","D5:1 F5:.5 E5:.5 D5:1 Bb4:1","C5:3 r:1"],
  melodyB:["A4:2 C5:2","G4:3 r:1","F4:1 A4:1 D5:2","D5:3 r:1","C5:1 A4:1 F5:2","E5:2 C5:2","D5:2 F5:1 D5:1","E5:2 G4:2"],
  layers:[{part:"pad",inst:"wpad",vol:.045},{part:"arp",inst:"wharp",vol:.07,step:1},{part:"bass",inst:"wpizz",vol:.11,beats:[0,2]},{part:"harmony",inst:"wpad",vol:.025},{part:"counter",inst:"wpad",vol:.025}]},
 battle:{name:"Hold the Line",bpm:116,chords:["Dm","Dm","Bb","C","Dm","Dm","Gm","A"],form:["A","B","air","alt"],
  lead:"wbrass",alt:"whorn",
  melody:["D5:1.5 A4:.5 D5:.5 E5:.5 F5:1","E5:1 D5:1 A4:2","F5:1.5 D5:.5 F5:.5 G5:.5 A5:1","G5:2 E5:1 C5:1","D5:1.5 A4:.5 D5:.5 E5:.5 F5:1","A5:1 G5:.5 F5:.5 E5:1 D5:1","Bb4:1 D5:1 G5:1 F5:.5 E5:.5","E5:2 C#5:1 A4:1"],
  melodyB:["A4:2 D5:2","F5:3 E5:1","D5:2 F5:2","E5:3 C5:1","D5:1 E5:1 F5:1 A5:1","A5:2 F5:2","G5:1.5 F5:.5 D5:2","E5:2 C#5:2"],
  layers:[{part:"ostinato",inst:"wspic",vol:.04},{part:"bass",inst:"wlowbrass",vol:.09,beats:[0,2]},{part:"drum",inst:"timp",vol:.16,pattern:"x.......x.....x."},
   {part:"pad",inst:"wchoir",vol:.04,from:2},{part:"drum",inst:"snare",vol:.035,pattern:"....x.......x...",from:2},{part:"double",inst:"wbrass",vol:.03,from:3},{part:"drum",inst:"tom",vol:.08,pattern:"x.....x...x.....",from:3},{part:"cello",inst:"wpad",vol:.04},{part:"counter",inst:"wpad",vol:.025},{part:"harmony",inst:"whorn",vol:.03,from:2}]},
 boss:{name:"The Tyrant Walks",bpm:96,chords:["Cm","Db","Cm","Db","Ab","Bb","Cm","G"],form:["A","B","air","A"],
  lead:"wlowbrass",alt:"wpad",
  melody:["C4:1.5 C4:.5 Eb4:1 G4:1","Ab4:1.5 G4:.5 F4:1 Db4:1","C4:1.5 C4:.5 Eb4:1 G4:1","Ab4:1 Bb4:1 Ab4:1 G4:1","C5:2 Bb4:1 Ab4:1","D5:2 C5:1 Bb4:1","Eb5:1.5 D5:.5 C5:1 G4:1","G4:2 B4:1 D5:1"],
  melodyB:["G4:2 Eb4:2","F4:2 Ab4:2","G4:3 C4:1","Db4:2 F4:2","Eb4:2 C4:2","D4:2 F4:2","Eb4:2 G4:1 C5:1","D4:2 B3:2"],
  layers:[{part:"pad",inst:"wchoir",vol:.06},{part:"bass",inst:"wbass",vol:.12,beats:[0,2]},{part:"drum",inst:"tom",vol:.12,pattern:"x.....x.x.......",from:2},{part:"drum",inst:"timp",vol:.18,pattern:"x.......x......."},{part:"double",inst:"wbrass",vol:.035},{part:"harmony",inst:"wpad",vol:.03},{part:"cello",inst:"wpad",vol:.045}]}
};
for(const t of Object.values(THEMES)){t.lines=t.melody.map(line);t.linesB=t.melodyB.map(line);}
// Which section bar `bar` (counted from the start of the theme) falls in.
export const sectionFor=(theme,bar)=>{const T=typeof theme==="string"?THEMES[theme]:theme;return T.form?T.form[Math.floor(bar/T.chords.length)%T.form.length]:"A";};

export function pickMood({title=false,phase="ready",boss=false}={}){if(title)return "menu";if(phase==="won"||phase==="lost")return "end";if(phase==="active")return boss?"boss":"battle";return "calm";}
export const intensityFor=wave=>wave>=20?3:wave>=10?2:1;

// ---- Instruments. Every voice is a few oscillators or a noise burst through a filter and an envelope. ----
let noiseBuf=null;
function noiseBuffer(ac){if(noiseBuf&&noiseBuf.sampleRate===ac.sampleRate)return noiseBuf;const len=ac.sampleRate*2,b=ac.createBuffer(1,len,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;return noiseBuf=b;}
function out(ac,dest,pan){if(!pan||!ac.createStereoPanner)return dest;const p=ac.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));p.connect(dest);return p;}
function env(ac,t,dur,vol,attack,release,dest){const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.setValueAtTime(vol,t+Math.max(attack,dur-release));g.gain.exponentialRampToValueAtTime(.0001,t+dur+release);g.connect(dest);return g;}
function oscs(ac,t,stop,f,types,detunes,dest,{vib=0,slide=0,slideTime=0}={}){let lfo=null;if(vib){lfo=ac.createOscillator();const lg=ac.createGain();lfo.frequency.value=5.2;lg.gain.value=vib;lfo.connect(lg);lfo.start(t);lfo.stop(stop);lfo.lg=lg;}
 types.forEach((type,i)=>{const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f*slide),t+slideTime);o.detune.value=detunes[i]||0;if(lfo)lfo.lg.connect(o.detune);o.connect(dest);o.start(t);o.stop(stop);});}
function filt(ac,type,freq,q,dest){const f=ac.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;f.connect(dest);return f;}
function noiseHit(ac,t,dur,vol,type,freq,q,dest){const s=ac.createBufferSource();s.buffer=noiseBuffer(ac);const g=ac.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);g.connect(dest);s.connect(filt(ac,type,freq,q,g));s.start(t,Math.random()*1.5);s.stop(t+dur+.05);}
export const INSTRUMENTS={
 strings(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,Math.min(.35,dur*.4),.45,d);oscs(ac,t,t+dur+.5,f,["sawtooth","sawtooth","sawtooth"],[-9,0,10],filt(ac,"lowpass",1700,.7,g),{vib:5});},
 choir(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,Math.min(.5,dur*.4),.6,d),lp=filt(ac,"lowpass",1500,.5,g);const bp=filt(ac,"bandpass",750,.9,lp);oscs(ac,t,t+dur+.65,f,["sawtooth","sawtooth","triangle"],[-13,12,0],bp,{vib:7});},
 brass(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.05,.16,d),lp=ac.createBiquadFilter();lp.type="lowpass";lp.Q.value=1.4;lp.frequency.setValueAtTime(350,t);lp.frequency.linearRampToValueAtTime(2600,t+.07);lp.frequency.exponentialRampToValueAtTime(1300,t+.4);lp.connect(g);oscs(ac,t,t+dur+.2,f,["sawtooth","sawtooth"],[-6,7],lp,{vib:dur>.6?4:0});},
 horn(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.08,.25,d);oscs(ac,t,t+dur+.3,f,["sawtooth","triangle"],[-4,4],filt(ac,"lowpass",950,.8,g),{vib:dur>.6?4:0});},
 lowbrass(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.04,.15,d),lp=ac.createBiquadFilter();lp.type="lowpass";lp.Q.value=2;lp.frequency.setValueAtTime(220,t);lp.frequency.linearRampToValueAtTime(1100,t+.06);lp.frequency.exponentialRampToValueAtTime(600,t+.5);lp.connect(g);oscs(ac,t,t+dur+.2,f,["sawtooth","sawtooth","square"],[-8,8,-1200],lp);},
 flute(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.07,.12,d);oscs(ac,t,t+dur+.15,f,["sine","triangle"],[0,2],filt(ac,"lowpass",3200,.5,g),{vib:dur>.5?9:3});noiseHit(ac,t,.09,vol*.25,"bandpass",f*2,2,d);},
 harp(ac,t,f,dur,vol,d){const g=ac.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+1.6);g.connect(d);oscs(ac,t,t+1.7,f,["triangle","sine"],[0,1200],filt(ac,"lowpass",2600,.3,g));},
 pizz(ac,t,f,dur,vol,d){const g=ac.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+.45);g.connect(d);oscs(ac,t,t+.5,f,["triangle","sawtooth"],[0,3],filt(ac,"lowpass",900,1,g));},
 spic(ac,t,f,dur,vol,d){const g=env(ac,t,Math.min(dur,.12),vol,.008,.08,d);oscs(ac,t,t+.3,f,["sawtooth","sawtooth"],[-7,7],filt(ac,"lowpass",2300,.8,g));},
 bass(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.02,.2,d);oscs(ac,t,t+dur+.25,f,["triangle","sawtooth"],[0,-3],filt(ac,"lowpass",520,1,g));},
 bell(ac,t,f,dur,vol,d){[[1,1],[2.76,.4],[5.4,.2]].forEach(([k,v])=>{const g=ac.createGain();g.gain.setValueAtTime(vol*v,t);g.gain.exponentialRampToValueAtTime(.0001,t+1.4/k+.2);g.connect(d);oscs(ac,t,t+1.6,f*k,["sine"],[0],g);});},
 timp(ac,t,f,dur,vol,d){const g=ac.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+.9);g.connect(d);oscs(ac,t,t+1,f,["sine","triangle"],[0,0],g,{slide:.86,slideTime:.35});noiseHit(ac,t,.12,vol*.5,"lowpass",420,.7,d);},
 tom(ac,t,f,dur,vol,d){const g=ac.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+.5);g.connect(d);oscs(ac,t,t+.55,85,["sine"],[0],g,{slide:.55,slideTime:.3});noiseHit(ac,t,.15,vol*.7,"bandpass",320,1,d);},
 snare(ac,t,f,dur,vol,d){noiseHit(ac,t,.16,vol,"bandpass",2300,.8,d);const g=ac.createGain();g.gain.setValueAtTime(vol*.6,t);g.gain.exponentialRampToValueAtTime(.0001,t+.09);g.connect(d);oscs(ac,t,t+.1,190,["triangle"],[0],g);},
 shaker(ac,t,f,dur,vol,d){noiseHit(ac,t,.05,vol,"highpass",7000,.7,d);},
 cymbal(ac,t,f,dur,vol,d){noiseHit(ac,t,1.6,vol,"highpass",5500,.5,d);noiseHit(ac,t,.5,vol*.6,"bandpass",9000,1,d);},
 // Music instruments: rounder waves, lower filters, slower attacks and gentler vibrato than the effect sounds above.
 wpad(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,Math.min(.6,dur*.45),.9,d);oscs(ac,t,t+dur+1,f,["sawtooth","triangle","triangle"],[-7,0,7],filt(ac,"lowpass",Math.min(950,f*4),.4,g),{vib:3});},
 wchoir(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,Math.min(.7,dur*.45),1,d);oscs(ac,t,t+dur+1.1,f,["triangle","triangle","sine"],[-9,9,0],filt(ac,"lowpass",1000,.5,g),{vib:4});},
 whorn(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.12,.35,d);oscs(ac,t,t+dur+.4,f,["triangle","sine","sawtooth"],[-3,3,0],filt(ac,"lowpass",Math.min(900,f*2.2),.5,g),{vib:dur>.6?3:0});},
 wbrass(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.07,.25,d),lp=ac.createBiquadFilter();lp.type="lowpass";lp.Q.value=.6;lp.frequency.setValueAtTime(300,t);lp.frequency.linearRampToValueAtTime(1300,t+.1);lp.frequency.exponentialRampToValueAtTime(800,t+.5);lp.connect(g);oscs(ac,t,t+dur+.3,f,["sawtooth","triangle"],[-5,5],lp,{vib:dur>.6?3:0});},
 wlowbrass(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.06,.25,d),lp=ac.createBiquadFilter();lp.type="lowpass";lp.Q.value=.7;lp.frequency.setValueAtTime(200,t);lp.frequency.linearRampToValueAtTime(750,t+.09);lp.frequency.exponentialRampToValueAtTime(450,t+.5);lp.connect(g);oscs(ac,t,t+dur+.3,f,["sawtooth","triangle","sine"],[-6,6,-1200],lp);},
 wflute(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.1,.25,d);oscs(ac,t,t+dur+.3,f,["sine","triangle"],[0,2],filt(ac,"lowpass",2000,.4,g),{vib:dur>.5?5:0});noiseHit(ac,t,.12,vol*.08,"bandpass",f*2,1.5,d);},
 wharp(ac,t,f,dur,vol,d){const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+2);g.connect(d);oscs(ac,t,t+2.1,f,["triangle"],[0],filt(ac,"lowpass",1600,.3,g));},
 wpizz(ac,t,f,dur,vol,d){const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+.6);g.connect(d);oscs(ac,t,t+.65,f,["triangle"],[0],filt(ac,"lowpass",700,.5,g));},
 wspic(ac,t,f,dur,vol,d){const g=env(ac,t,Math.min(dur,.14),vol,.015,.1,d);oscs(ac,t,t+.35,f,["triangle","sawtooth"],[-5,5],filt(ac,"lowpass",1100,.5,g));},
 wbass(ac,t,f,dur,vol,d){const g=env(ac,t,dur,vol,.04,.3,d);oscs(ac,t,t+dur+.35,f,["triangle","sine"],[0,0],filt(ac,"lowpass",380,.5,g));}
};
function voice(ac,inst,t,m,dur,vol,dest,pan=0){INSTRUMENTS[inst](ac,t,hz(m),dur,vol,out(ac,dest,pan));}

// The chord tone a third to a sixth under a melody note: the harmony line that makes the tune sound fuller.
const below=(ch,m)=>{let best=m-12;for(const c of ch)for(let k=c-24;k<m-2;k+=12)if(k>best)best=k;return best;};
// Schedule one bar of a theme starting at time t. Used live and by the offline renderer (tests, previews).
export function scheduleBar(ac,dest,theme,bar,t,intensity=1,rnd=Math.random){
 const T=typeof theme==="string"?THEMES[theme]:theme,beat=60/T.bpm,b=bar%T.chords.length,ch=chord(T.chords[b]),sec=sectionFor(T,bar);
 // The tune for this pass (none during an "air" pass) and who plays it. Each note's loudness varies a little, like a player.
 const tune=sec==="air"?[]:(sec==="B"?T.linesB:T.lines)[b],lead=sec==="alt"?T.alt:T.lead,shift=sec==="alt"&&lead!=="wlowbrass"?-12:0;
 const leadVol=lead==="wlowbrass"?.09:lead==="wflute"?.075:lead==="wpad"?.06:.07,human=()=>.88+rnd()*.2;
 for(const n of tune)voice(ac,lead,t+n.beat*beat,n.m+shift,n.len*beat*.95,leadVol*human(),dest,.12);
 for(const L of T.layers){if(L.from&&intensity<L.from)continue;const v=L.vol;
  if(L.part==="pad")ch.forEach((m,i)=>voice(ac,L.inst,t,m+12,beat*4,v,dest,(i-1)*.35));
  else if(L.part==="arp"){const tones=[...ch.map(m=>m+12),ch[0]+24,ch[1]+24],step=sec==="air"?L.step*2:L.step;for(let s=0,i=0;s<4;s+=step,i++)voice(ac,L.inst,t+s*beat,tones[[0,1,2,3,4,3,2,1][(i+b)%8]],beat*step,v*human(),dest,-.3+.15*(i%4));}
  else if(L.part==="bass")for(const s of L.beats)voice(ac,L.inst,t+s*beat,ch[0]-12,beat*(L.beats.length>2?.5:L.beats.length>1?1.8:3.8),v,dest);
  else if(L.part==="ostinato")for(let s=0;s<8;s++)voice(ac,L.inst,t+s*beat/2,[ch[0],ch[0]+12,ch[2],ch[0]+12][s%4],beat/2,v*(s%2?.6:1)*human(),dest,-.25);
  else if(L.part==="tremolo")for(let s=0;s<16;s++)voice(ac,L.inst,t+s*beat/4,ch[s%8<4?1:2]+12,beat/4,v*(s%4?.6:1),dest,.3);
  else if(L.part==="double")for(const n of tune)voice(ac,L.inst,t+n.beat*beat,n.m+(T.lead==="wlowbrass"||T.lead==="lowbrass"?12:-12),n.len*beat*.95,v,dest,-.12);
  else if(L.part==="harmony")for(const n of tune){const h=below(ch,n.m);voice(ac,L.inst,t+n.beat*beat,h,n.len*beat*.95,v,dest,-.2);}
  else if(L.part==="counter"){voice(ac,L.inst,t,ch[2]+12,beat*2,v,dest,.35);voice(ac,L.inst,t+beat*2,ch[1]+12,beat*2,v,dest,.35);}
  else if(L.part==="cello"){voice(ac,L.inst,t,ch[0]-12,beat*2,v,dest,-.35);voice(ac,L.inst,t+beat*2,ch[2]-12,beat*2,v,dest,-.35);}
  else if(L.part==="drum"){if(sec==="air"&&L.inst!=="timp")continue;const hits=L.hits?(L.hits[b]||[]):[...L.pattern].flatMap((c,i)=>c==="x"?[i/4]:[]);for(const s of hits)voice(ac,L.inst,t+s*beat,L.inst==="timp"?ch[0]-12:0,beat,v,dest);}}
 return beat*4;
}
export function reverb(ac,seconds=2.4){const len=Math.floor(ac.sampleRate*seconds),b=ac.createBuffer(2,len,ac.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2);}const r=ac.createConvolver();r.buffer=b;return r;}

// ---- Voice barks: short made-up "mumble" speech, like the chatter of little heroes. No words, no audio files. ----
// A buzzy source runs through two vowel filters (formants) that jump between vowels each syllable, with a breath
// of noise for consonants. Each tower school and commander has its own pitch, speed and timbre.
const VOWELS=[[800,1200],[400,2000],[300,2300],[480,820],[330,700]];
export const VOICES={
 W:{f0:240,shift:1.15,rate:.1,wave:"triangle",breath:.1},
 U:{f0:200,shift:1.05,rate:.105,wave:"sawtooth",breath:.3},
 B:{f0:110,shift:.85,rate:.125,wave:"sawtooth",breath:.18,rasp:.45},
 R:{f0:160,shift:1,rate:.085,wave:"square",breath:.15,rasp:.2},
 G:{f0:100,shift:.8,rate:.14,wave:"sawtooth",breath:.08}
};
export const COMMANDER_VOICES={krenko:{f0:320,shift:1.3,rate:.07,wave:"square",breath:.2},talrand:{f0:150,shift:1,rate:.12,wave:"triangle",breath:.35},
 omnath:{f0:85,shift:.75,rate:.16,wave:"sawtooth",breath:.05},edgar:{f0:120,shift:.9,rate:.12,wave:"sawtooth",breath:.15,rasp:.25},
 lightpaws:{f0:280,shift:1.2,rate:.09,wave:"triangle",breath:.12},meren:{f0:200,shift:.95,rate:.11,wave:"sawtooth",breath:.3,rasp:.3},
 teysa:{f0:210,shift:1.05,rate:.11,wave:"triangle",breath:.1},korvold:{f0:80,shift:.8,rate:.13,wave:"square",breath:.15,rasp:.6},
 atraxa:{f0:250,shift:1.1,rate:.1,wave:"triangle",breath:.2,choir:1},urdragon:{f0:62,shift:.7,rate:.15,wave:"sawtooth",breath:.2,rasp:.8}};
// Pitch shape of each kind of line, one number per syllable: a question when picked, firm when built, a cheer on upgrade.
export const LINES={select:[1,1.22],build:[1.1,1,.84],upgrade:[1,1.18,1.34,1.12],attack:[1.32,1.12,.92],move:[1.06,.88],ability:[1.1,1.3,1.22,1.42,1.05]};
export function voiceFor({color="R",commander=null,tier=1}={}){const v={...(COMMANDER_VOICES[commander]||VOICES[color]||VOICES.R)};if(!commander)v.f0*=1-.05*(Math.min(4,tier)-1);return v;}
export function bark(ac,t,profile,kind,dest,vol=.26,rnd=Math.random){
 const P={...VOICES.R,...profile},C=LINES[kind]||LINES.select,syl=P.rate*(kind==="attack"?.8:1),end=t+C.length*syl;
 const amp=ac.createGain();amp.gain.setValueAtTime(0,t);amp.connect(dest);const mix=ac.createGain();mix.gain.value=1.6;mix.connect(amp);
 const f1=filt(ac,"bandpass",500,5,mix),f2=filt(ac,"bandpass",1500,8,mix),src=ac.createGain();src.gain.value=1;src.connect(f1);src.connect(f2);
 const oscsOn=[[P.wave,1,1]];if(P.rasp)oscsOn.push(["square",.5,P.rasp]);if(P.choir)oscsOn.push(["sawtooth",1.5,.5]);
 const live=oscsOn.map(([type,k,g])=>{const o=ac.createOscillator(),og=ac.createGain();o.type=type;og.gain.value=g;o.connect(og);og.connect(src);o.start(t);o.stop(end+.25);return [o,k];});
 C.forEach((c,i)=>{const s=t+i*syl,v=VOWELS[Math.floor(rnd()*VOWELS.length)],f=P.f0*c*(1+(rnd()-.5)*.08);
  for(const [o,k] of live)o.frequency.setTargetAtTime(f*k,s,.012);
  f1.frequency.setTargetAtTime(v[0]*P.shift,s,.018);f2.frequency.setTargetAtTime(v[1]*P.shift,s,.018);
  amp.gain.setTargetAtTime(vol,s+.004,.012);amp.gain.setTargetAtTime(vol*.12,s+syl*.72,.014);
  if(rnd()<.55)noiseHit(ac,s,.035,vol*(.15+P.breath),"highpass",2800,.7,dest);});
 amp.gain.setTargetAtTime(0,end,.03);return end-t+.1;
}

// Music sits well under the effects: it is background, not the main event.
export const MUSIC_VOL=.24,MUSIC_DUCK=.14,SFX_VOL=1;
// Saved choices. Before v2 "sound off" also silenced the music, so an old "sound off" keeps the music off too.
export function loadPrefs(storage){let saved={};try{saved=JSON.parse(storage?.getItem(KEY)||"{}")||{};}catch{}
 const p={sound:true,music:true,voice:true,...saved};if(!(saved.v>=2)&&saved.sound===false)p.music=false;p.v=2;return p;}
export function createSfx(storage=null){
 let ac=null,sampler=null,master=null,dry=null,musicGain=null,musicBus=null,timer=0,enabled=false,mood="menu",moodNow=null,intensity=1,bar=0,nextBar=0;const last={},barOf={};
 let prefs=loadPrefs(storage);let barkAt=0,attackAt=0;
 const save=()=>{try{storage?.setItem(KEY,JSON.stringify(prefs));}catch{}};
 function ensure(){if(ac)return ac;const AC=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AC)return null;ac=new AC();
  const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(ac.destination);
  master=ac.createGain();master.gain.value=.6;master.connect(comp);
  const room=reverb(ac),wet=ac.createGain();wet.gain.value=.32;room.connect(wet);wet.connect(master);
  dry=ac.createGain();dry.gain.value=prefs.sound?SFX_VOL:0;dry.connect(master);const sfxSend=ac.createGain();sfxSend.gain.value=.25;dry.connect(sfxSend);sfxSend.connect(room);
  musicGain=ac.createGain();musicGain.gain.value=prefs.music?MUSIC_VOL:0;musicGain.connect(master);const musicSend=ac.createGain();musicSend.gain.value=.7;musicGain.connect(musicSend);musicSend.connect(room);
  try{sampler=createSampler(ac,dry);sampler.load();}catch{sampler=null;}
  return ac;}
 // Short sounds. `o.pan` (−1 left … 1 right) places a sound where it happened on the battlefield.
 const play1=(inst,m,dur,vol,o,delay=0)=>INSTRUMENTS[inst](ac,ac.currentTime+delay,hz(m),dur,vol,out(ac,dry,o?.pan||0));
 function tone(freq,dur,{type="sine",vol=.3,attack=.005,slide=0,delay=0}={},o){const t=ac.currentTime+delay,osc=ac.createOscillator(),g=ac.createGain();osc.type=type;osc.frequency.setValueAtTime(freq,t);if(slide)osc.frequency.exponentialRampToValueAtTime(Math.max(30,freq*slide),t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);osc.connect(g);g.connect(out(ac,dry,o?.pan||0));osc.start(t);osc.stop(t+dur+.02);}
 function noise(dur,{vol=.25,freq=900,q=1,delay=0}={},o){noiseHit(ac,ac.currentTime+delay,dur,vol,"bandpass",freq,q,out(ac,dry,o?.pan||0));}
 const fanfare=(notes,inst,vol,step,o)=>notes.forEach((n,i)=>n&&play1(inst,midi(n),step*1.6,vol,o,i*step));
 const sounds={
  click:o=>tone(660,.06,{type:"triangle",vol:.12},o),
  build:o=>{noise(.18,{vol:.35,freq:300},o);play1("timp",midi("D2"),.4,.3,o);play1("pizz",midi("A3"),.2,.15,o,.05);},
  upgrade:o=>{["D5","F5","A5","D6"].forEach((n,i)=>play1("harp",midi(n),.3,.13,o,i*.05));play1("bell",midi("A6"),.3,.04,o,.2);},
  smash:o=>{noise(.22,{vol:.3,freq:160},o);tone(70,.25,{type:"sine",vol:.35,slide:.6},o);},
  shot_arcane:o=>tone(880,.12,{type:"sine",vol:.05,slide:1.6},o),
  shot_strike:o=>{tone(520,.08,{type:"triangle",vol:.06,slide:.5},o);noise(.04,{vol:.05,freq:3000,q:3},o);},
  shot_splash:o=>{noise(.25,{vol:.14,freq:220},o);tone(90,.2,{type:"sine",vol:.14,slide:.5},o);},
  shot_chain:o=>{noise(.12,{vol:.08,freq:4000,q:.6},o);tone(1400,.08,{type:"square",vol:.025,slide:.6},o);},
  shot_hex:o=>tone(180,.25,{type:"sawtooth",vol:.035,slide:1.4},o),
  shot_root:o=>{noise(.15,{vol:.07,freq:500,q:4},o);},
  shot_mirror:o=>{tone(1320,.15,{type:"sine",vol:.04},o);tone(1760,.15,{type:"sine",vol:.03,delay:.04},o);},
  // Barracks fighters, the commander and the chapel each have their own sound (fx.mjs sends these on a strike).
  melee_legion:o=>{noise(.06,{vol:.07,freq:3600,q:5},o);tone(1900,.09,{type:"triangle",vol:.03,slide:.9},o);},
  melee_necropolis:o=>{noise(.03,{vol:.08,freq:1500,q:8},o);noise(.03,{vol:.06,freq:1100,q:8,delay:.05},o);},
  melee_goblin:o=>{tone(900,.07,{type:"square",vol:.022,slide:1.5},o);noise(.04,{vol:.05,freq:2200,q:2},o);},
  melee_beast:o=>{noise(.18,{vol:.09,freq:260,q:3},o);tone(110,.16,{type:"sawtooth",vol:.035,slide:.7},o);},
  melee_token:o=>{noise(.05,{vol:.06,freq:1800,q:3},o);},
  melee_commander:o=>{noise(.08,{vol:.09,freq:2600,q:4},o);tone(330,.12,{type:"triangle",vol:.06,slide:.6},o);},
  heal:o=>{play1("bell",midi("E6"),.18,.025,o);play1("bell",midi("B6"),.18,.02,o,.05);},
  sell:o=>{play1("bell",midi("E6"),.2,.05,o);play1("bell",midi("A6"),.2,.05,o,.07);},
  hit:o=>noise(.05,{vol:.06,freq:2400,q:2},o),
  kill:o=>{noise(.09,{vol:.12,freq:1200},o);tone(1320,.08,{type:"triangle",vol:.05},o);},
  coin:o=>play1("bell",midi("G6"),.1,.04,o),
  harvest:o=>{play1("bell",midi("D6"),.2,.05,o);play1("bell",midi("A6"),.2,.04,o,.06);},
  harvestBig:o=>["D6","F#6","A6","D7"].forEach((n,i)=>play1("bell",midi(n),.2,.04,o,i*.05)),
  leak:o=>{play1("lowbrass",midi("D2"),.5,.16,o);noise(.25,{vol:.2,freq:200},o);},
  // Horn call when a wave starts; a low brass and drum roll when a boss arrives.
  wave:o=>{fanfare(["A3","D4",null,"A4"],"horn",.14,.16,o);play1("timp",midi("D2"),.5,.25,o);},
  boss:o=>{fanfare(["C3","Db3","C3"],"lowbrass",.2,.3,o);for(let i=0;i<10;i++)play1("timp",midi("C2"),.2,.08+.02*i,o,i*.07);play1("choir",midi("G4"),1.4,.07,o,.2);play1("cymbal",0,1,.1,o,.7);},
  bossDown:o=>{fanfare(["G4","C5","E5","G5"],"brass",.13,.1,o);play1("timp",midi("C2"),.5,.3,o,.3);play1("cymbal",0,1,.08,o,.3);},
  cast:o=>{noise(.3,{vol:.1,freq:1800,q:.7},o);play1("choir",midi("A4"),.5,.06,o);play1("bell",midi("E6"),.4,.04,o,.05);},
  ability:o=>{play1("brass",midi("D4"),.3,.1,o);play1("brass",midi("A4"),.4,.09,o,.12);},
  victory:o=>{fanfare(["D4","F#4","A4","D5",null,"A4","D5"],"brass",.15,.15,o);["D3","F#3","A3"].forEach(n=>play1("strings",midi(n)+12,1.8,.07,o,.9));play1("timp",midi("D2"),.5,.3,o,.9);play1("cymbal",0,1,.12,o,.9);},
  defeat:o=>{["A3","F3","D3","C#3"].forEach((n,i)=>play1("strings",midi(n),.7,.09,o,i*.35));play1("lowbrass",midi("D2"),2,.12,o,1);play1("timp",midi("D2"),.6,.25,o,1);},
  star:o=>play1("bell",midi("A6"),.25,.07,o),
  // Booster pack opening (packfx.mjs): shake, tear, deal, flip (pitch climbs per card), rarity reveals and the pick.
  packShake:o=>{for(let i=0;i<6;i++)noise(.07,{vol:.06+.025*i,freq:420+i*90,q:1.5,delay:i*.12},o);play1("timp",midi("A1"),.8,.12,o);},
  packTear:o=>{noise(.32,{vol:.32,freq:2200,q:.5},o);tone(380,.3,{type:"sawtooth",vol:.05,slide:3},o);["A5","C#6","E6","A6"].forEach((n,i)=>play1("bell",midi(n),.4,.06,o,.08+i*.05));play1("cymbal",0,1,.07,o,.05);},
  cardDeal:o=>noise(.05,{vol:.08,freq:2600,q:1.2},o),
  cardFlip:o=>{noise(.07,{vol:.14,freq:3400,q:1.4},o);play1("harp",midi(["A4","C#5","E5","A5","C#6"][Math.min(4,o?.step||0)]),.35,.1,o,.03);},
  revealUncommon:o=>{play1("bell",midi("E6"),.3,.05,o);play1("bell",midi("B6"),.3,.04,o,.06);},
  revealRare:o=>{["E5","G#5","B5","E6","G#6"].forEach((n,i)=>play1("harp",midi(n),.5,.1,o,i*.045));play1("bell",midi("B6"),.6,.06,o,.24);play1("choir",midi("E5"),1.1,.06,o,.05);},
  revealMythic:o=>{fanfare(["A4","E5","A5"],"brass",.12,.09,o);play1("choir",midi("A4"),1.4,.08,o);play1("timp",midi("A1"),.6,.25,o);play1("cymbal",0,1.2,.1,o,.18);["A6","C#7","E7"].forEach((n,i)=>play1("bell",midi(n),.5,.05,o,.3+i*.06));},
  packPick:o=>{play1("harp",midi("A5"),.3,.1,o);play1("bell",midi("E6"),.4,.06,o,.08);play1("bell",midi("A6"),.5,.05,o,.16);}
 };
 const gaps={shot_arcane:90,shot_strike:80,shot_splash:140,shot_chain:110,shot_hex:160,shot_root:160,shot_mirror:120,melee_legion:110,melee_necropolis:110,melee_goblin:110,melee_beast:150,melee_token:120,melee_commander:120,heal:350,smash:120,hit:45,kill:60,coin:70,harvest:180,harvestBig:260,leak:150,ability:300};
 function play(name,o){if(!prefs.sound||!ensure())return;if(ac.state==="suspended")ac.resume();const now=performance.now();if(gaps[name]&&now-(last[name]||0)<gaps[name])return;last[name]=now;sounds[name]?.(o);sampler?.play(name,{pan:o?.pan||0});}
 // ---- Music scheduler: looks a little ahead and queues whole bars, switching theme on a bar line. ----
 // Each theme gets its own bus so a change of mood can fade the old one out while the new one fades in.
 function newBus(t,fade){const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+fade);g.connect(musicGain);return g;}
 function fadeBus(fade=.75){if(!musicBus)return;const b=musicBus,t=ac.currentTime;b.gain.cancelScheduledValues?.(t);b.gain.setTargetAtTime(0,t,fade/3);setTimeout(()=>{try{b.disconnect();}catch{}},fade*1000+3000);musicBus=null;}
 function tick(){if(!ac||ac.state!=="running")return;const playing=enabled&&prefs.music;
  if(!playing||mood==="end"){if(musicBus)fadeBus();if(moodNow)barOf[moodNow]=bar;moodNow=null;return;}
  const now=ac.currentTime;if(!musicBus||nextBar<now-.1){nextBar=now+.08;if(musicBus&&moodNow===mood){fadeBus();musicBus=newBus(nextBar,.6);}}
  while(nextBar<now+.35){if(mood!==moodNow||!musicBus){
    // Crossfade into the new theme, starting at the top of the section it was last in.
    if(moodNow)barOf[moodNow]=bar;if(musicBus)fadeBus(1.5);moodNow=mood;const L=THEMES[mood].chords.length;bar=Math.floor((barOf[mood]||0)/L)*L;musicBus=newBus(nextBar,1.5);}
   nextBar+=scheduleBar(ac,musicBus,moodNow,bar++,nextBar,intensity);}
 }
 function refresh(){clearInterval(timer);timer=0;if(!(enabled&&prefs.music)){if(ac&&musicBus)fadeBus();if(moodNow)barOf[moodNow]=bar;moodNow=null;return;}if(!ensure())return;timer=setInterval(tick,60);tick();}
 function music(on){enabled=on;refresh();}
 function setMood(name,level=1){mood=THEMES[name]||name==="end"?name:"calm";intensity=level;}
 function setSound(on){prefs.sound=on;save();ensure();if(dry){dry.gain.cancelScheduledValues?.(0);dry.gain.value=on?SFX_VOL:0;}}
 function setMusic(on){prefs.music=on;save();ensure();if(musicGain){musicGain.gain.cancelScheduledValues?.(0);musicGain.gain.value=on?MUSIC_VOL:0;}refresh();}
 function setVoice(on){prefs.voice=on;save();}
 // Speak a bark. Never more than one at a time; the music dips under it so it is heard on a phone speaker.
 function say(who,kind,o){if(!prefs.sound||!prefs.voice||!ensure())return false;if(ac.state==="suspended")ac.resume();const now=performance.now();if(now-barkAt<650)return false;barkAt=now;
  const t=ac.currentTime+.04,len=bark(ac,t,voiceFor(who),kind,out(ac,dry,o?.pan||0));
  if(prefs.music&&musicGain){const g=musicGain.gain;g.cancelScheduledValues?.(t);g.setTargetAtTime(MUSIC_DUCK,t,.04);g.setTargetAtTime(MUSIC_VOL,t+len,.25);}return true;}
 // Towers shout in battle only now and then: at most every 7 seconds, and only some of those chances.
 function attackDue(){if(!prefs.sound||!prefs.voice)return false;const now=performance.now();if(now-attackAt<7000||now-barkAt<1500)return false;attackAt=now;return Math.random()<.4;}
 function unlock(){if(ensure()&&ac.state==="suspended")ac.resume();}
 return {play,music,mood:setMood,setSound,setMusic,setVoice,say,attackDue,unlock,get prefs(){return {...prefs};},get state(){return {mood,playing:moodNow,intensity,enabled};}};
}
