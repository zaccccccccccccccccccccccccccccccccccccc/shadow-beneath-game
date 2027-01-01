import { Howl } from 'howler';
import page from '../assets/sfx/cue0.mp3';
import stamp from '../assets/sfx/cue1.mp3';
import fruit from '../assets/sfx/cue2.mp3';

const files={page,stamp,fruit};
type Cue=keyof typeof files;
const clips=new Map<Cue,Howl>();
let muted=false;
try { muted=localStorage.getItem('under-shadow-music')==='off'; } catch { /* Session preference only. */ }
export function muteEffects(value:boolean){
  muted=value;
  if(value)silenceEffects();
}
let previous:Howl|undefined;
let lastTime=-Infinity;

export function silenceEffects(){
  previous?.stop();
  previous=undefined;
}

export function cue(id:Cue){
  if(typeof document==='undefined'||document.hidden||performance.now()-lastTime<110)return;
  try{
    if(muted)return;
    lastTime=performance.now();
    let clip=clips.get(id);
    if(!clip){
      clip=new Howl({src:[files[id]],format:['mp3'],volume:{page:.23,stamp:.28,fruit:.24}[id],preload:true});
      clips.set(id,clip);
    }
    silenceEffects();
    previous=clip;
    clip.play();
  }catch{ /* Audio is optional on restricted devices. */ }
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.hidden)silenceEffects()});

