import { spirits, type SpiritId } from './game/spirits';
import './house.css';

const art = import.meta.glob('./assets/visual/*-*.webp',{eager:true,import:'default'}) as Record<string,string>;
const lessons = [
 ['兩份口供互相矛盾，先查時間和原件。','两份口供互相矛盾，先查时间和原件。'],
 ['傳聞傳了三遍，仍要找第一個目擊者。','传闻传了三遍，仍要找第一个目击者。'],
 ['禮物送到家門口，也要記錄和申報。','礼物送到家门口，也要记录和申报。'],
 ['親友參與投標，先申報關係並迴避。','亲友参与投标，先申报关系并回避。'],
 ['簽名之前，把缺少的附件追回來。','签名之前，把缺少的附件追回来。'],
 ['讓評分理由留在紙上，供別人核對。','让评分理由留在纸上，供别人核对。'],
];
type RecordOfSpirit = {owned:boolean; fed:number; snacks:number};
export function visitHouse(simple:boolean, read?:(id:SpiritId)=>RecordOfSpirit, feed?:(id:SpiritId)=>void){
 const preview = !read;
 const lookup = read ?? (()=>({owned:true,fed:6,snacks:0}));
 const tr=(tc:string,sc:string)=>simple?sc:tc;
 const lang=simple?'hans':'hant';
 const dialog=document.createElement('dialog');
 dialog.className=preview?'house entering tour':'house';
 dialog.setAttribute('aria-label',tr('六靈館','六灵馆'));
 dialog.innerHTML=`<header><strong>尋光　／　${tr('六靈館','六灵馆')}</strong><button class="exit">${tr('離開','离开')} ×</button></header>
 <section class="room"><div class="keeper" aria-hidden="true"></div><div class="cabinet"></div></section>
 <nav aria-label="選擇精靈"></nav><section class="plaque" aria-live="polite"><h2></h2><p></p><div class="forms"></div><button class="feed"></button></section>`;
 let timer=0;
 if(preview){
   const street=document.createElement('div');
   street.className='street-shot';
   street.setAttribute('aria-hidden','true');
   dialog.append(street);
   const enter=()=>{
     window.clearTimeout(timer);
     street.remove();
     dialog.classList.remove('entering');
     dialog.querySelector<HTMLButtonElement>('.cabinet [aria-pressed=true]')?.focus();
   };
   street.onclick=enter;
   timer=window.setTimeout(enter,matchMedia('(prefers-reduced-motion: reduce)').matches?0:1450);
 }
 document.body.append(dialog);
 const cabinet=dialog.querySelector<HTMLElement>('.cabinet')!;
 const forms=dialog.querySelector<HTMLElement>('.forms')!;
 const action=dialog.querySelector<HTMLButtonElement>('.feed')!;
 let selected=0, turn=0;
 const room = dialog.querySelector<HTMLElement>('.room')!;
 let start: number | undefined;
 let dragged = false;
 room.onpointerdown = event => {
   if (!event.isPrimary) return;
   start = event.clientX;
   dragged = false;
 };
 room.onpointercancel = () => {start=undefined};
 room.onpointerup = event => {
   if(start===undefined) return;
   const dx=event.clientX-start;
   start=undefined;
   if(Math.abs(dx)<30) return;
   dragged=true;
   show((selected+(dx<0?1:5))%6);
 };
 room.addEventListener('click',event=>{
   if(dragged && event.detail){ event.stopPropagation(); dragged=false; }
 },true);

 const buttons=spirits.map((s,i)=>{
   const button=document.createElement('button');
   button.style.setProperty('--i',String(i));
   const name=lookup(s.id).owned?s.name[lang]:'？';
   button.setAttribute('aria-label',name==='？'?tr('未領取','未领取')+' '+(i+1):name);
   button.innerHTML=`<span aria-hidden="true">✧</span>${name}`;
   button.onclick=()=>show(i);
   cabinet.append(button);
   return button;
 });
 const tabs=spirits.map((s,i)=>{
   const sign=document.createElement('button');
   sign.textContent=lookup(s.id).owned?s.name[lang]:'？';
   sign.setAttribute('aria-label',buttons[i].getAttribute('aria-label')!);sign.onclick=()=>show(i);
   dialog.querySelector('nav')!.append(sign);
   return sign;
 });
 function show(i:number){
   tabs.forEach((sign,index)=>sign.setAttribute('aria-pressed',String(index===i)));
   turn+=(i-selected+9)%6-3;
   selected=i;
   cabinet.style.setProperty('--turn',String(-turn*60)+'deg');
   const s=spirits[i], progress=lookup(s.id);
   const current=progress?.owned?(progress.fed>=6?2:progress.fed>=3?1:0):-1;
   buttons.forEach((b,j)=>{b.setAttribute('aria-pressed',String(i===j));});
   const title=dialog.querySelector('h2')!;
   const speech=dialog.querySelector('p')!;
   title.textContent=s.name[lang]+'  ·  '+s.virtue[lang];
   dialog.querySelector('p')!.textContent=tr('蓉姐　「','蓉姐　“')+lessons[i][Number(simple)]+tr('」','”');
   room.querySelector<HTMLElement>('.keeper')!.style.backgroundPositionX=['50%','0%','100%'][i%3];
   forms.replaceChildren();
   buttons.forEach((btn,j)=>{
     btn.querySelector('img')?.remove();
     btn.classList.toggle('sealed',!lookup(spirits[j].id).owned);
     const delta=(j-i+9)%6-3;
     btn.style.setProperty('--face',String(-delta*44)+'deg');
     btn.tabIndex=delta===0?0:-1;
     if(Math.abs(delta)!==1)return;
     const other=spirits[j], saved=lookup(other.id);
     if(!saved?.owned)return;
     const side=new Image();
     side.src=art['./assets/visual/'+other.id+'-'+other.forms[saved.fed>=6?2:saved.fed>=3?1:0].id+'.webp'];
     side.alt=other.name[lang]; side.style.height='72%';btn.append(side);
   });
   if(current<0){
     title.textContent=tr('？　未領取的伙伴','？　未领取的伙伴');
     speech.textContent=tr('蓉姐　「完成第','蓉姐　“完成第')+s.unlockAct+tr('幕後，記得在結算頁領取伙伴。」','幕后，记得在结算页领取伙伴。”');
     forms.onclick=null;
     action.textContent=tr('尚未領取','尚未领取');action.disabled=true;action.onclick=null;
     return;
   }
   function display(k:number){
 
     const img=new Image(); img.alt=s.forms[k][lang]; img.src=art['./assets/visual/'+s.id+'-'+s.forms[k].id+'.webp'];
     img.style.height=[62,77,95][k]+'%';
     buttons[i].querySelector('img')?.remove();
     buttons[i].append(img);
     Array.from(forms.querySelectorAll('button')).forEach((b,j)=>b.setAttribute('aria-pressed',String(k===j)));
   }
   s.forms.forEach((form,k)=>{
     const b=document.createElement('button');
     b.textContent=(k===current?'◆ ':'')+form[lang]+' · '+k*3;
     b.onclick=()=>display(k);
     forms.append(b);
   });
   display(Math.max(0,current));
   action.textContent=progress?.owned?tr('查看與投餵','查看与投喂')+'  ↗':tr('第','第')+s.unlockAct+tr('幕領取','幕领取');
   if(progress?.owned && !feed) action.textContent=tr('已領取','已领取')+' · '+progress.fed+'/6';
   action.hidden=preview;
   action.disabled=!progress?.owned || !feed;
   action.onclick=()=>{dialog.close();feed?.(s.id)};
   const note=document.createElement('small');
   note.textContent=s.fruit[lang]+'　'+(progress?.owned?tr('已餵','已喂')+' '+progress.fed+'/6 · '+tr('持有','持有')+' '+progress.snacks:tr('成長預覽 · 投餵 3、6 顆進化','成长预览 · 投喂 3、6 颗进化'));
   if(preview) note.textContent=s.fruit[lang]+' · '+tr('完整圖鑑','完整图鉴');
   forms.append(note);
   note.dataset.summary=note.textContent;
   forms.onclick=refreshNote;
   refreshNote();
   function refreshNote(){
     if(!note.isConnected)return;
     const k=Array.from(forms.querySelectorAll('button')).findIndex(b=>b.getAttribute('aria-pressed')==='true');
     if(preview){note.textContent=s.fruit[lang]+' · '+s.forms[k][lang];return}
     note.textContent=(k>current?tr('預覽 · ','预览 · '):k===current?tr('目前形態 · ','当前形态 · '):tr('已成長 · ','已成长 · '))+note.dataset.summary;
     }
 }
 const key=(e:KeyboardEvent)=>{
   e.stopPropagation();
   if(dialog.classList.contains('entering'))return;
   if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show((selected+(e.key==='ArrowLeft'?5:1))%6)}
 };
 dialog.addEventListener('keydown',key);
 dialog.querySelector('button')!.onclick=()=>dialog.close();
 dialog.onclose=()=>{window.clearTimeout(timer);dialog.remove()};
 show(Math.max(0,spirits.findIndex(s=>lookup(s.id).owned)));
 dialog.showModal();
 return dialog;
}
