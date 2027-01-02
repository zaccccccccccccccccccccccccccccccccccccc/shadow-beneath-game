import { prologueCopy } from './localization';
import { prologueCards } from './scene-flow';
import { createBrowserPrologueSpeech, type DialogueActor } from './prologue-voice';

const recordings = import.meta.glob('../assets/voices/intro-*.mp3', { eager:true, query:'?url', import:'default' });
export function dialogueActor(id:string): DialogueActor {
  if (id === 'mentor') return 'rong-jie';
  if (id === 'hill-guard') return 'colleague';
  switch(id){
    case 'supervisor': case 'colleague': case 'informant': case 'developer':
    case 'cafe-owner': case 'student': case 'treasurer': return id;
    default: return 'player';
  }
}

export function recordedLine(text:string, actor:DialogueActor):string | undefined {
  const i = prologueCards.findIndex((card,index)=>card.actor===actor && prologueCopy('Body',index)===text);
  return recordings['../assets/voices/intro-'+(i+1)+'.mp3'] as string | undefined;
}

export function createGameSpeech() {
  const browser = createBrowserPrologueSpeech();
  let clip: HTMLAudioElement | undefined;
  let serial=0;
  function cancel(){
    serial++;
    browser?.cancel();
    if(clip){
      clip.onended=clip.onerror=clip.onplaying=null;
      clip.pause();
      clip=undefined;
    }
  }
  function speak(text:string,end:()=>void,error:()=>void,actor:DialogueActor='rong-jie',started?:()=>void){
    cancel();
    const key=serial;
    const fallback=()=>{
      if(serial!==key)return;
      cancel();
      if(!browser){error();return;}
      browser.speak(text,end,error,actor,started);
    };
    const url=recordedLine(text,actor);
    if(!url || typeof Audio==='undefined'){fallback();return;}
    const audio=clip=new Audio(url);
    audio.onplaying=()=>{if(serial===key)started?.();};
    audio.onended=()=>{if(serial===key){cancel();end();}};
    audio.onerror=fallback;
    audio.play().catch(fallback);
  }
  return {speak,cancel};
}

