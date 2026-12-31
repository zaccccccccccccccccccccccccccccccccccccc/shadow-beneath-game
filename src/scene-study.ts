import {visitHouse} from './house';
import {getLocale} from './game/localization';
import './fonts.css';
import './scene-study.css';
import { mountCourtyard, type CourtyardView } from './visual/courtyard-scene';

const host = document.getElementById('study-scene')!;
const status = document.getElementById('study-status')!;
const controls = Array.from(document.querySelectorAll<HTMLButtonElement>('.study-tools button'));
controls.forEach(button => { button.disabled = true; });
const model = mountCourtyard(host, {
  interactive: true,
        onEnter:()=>document.getElementById('house-door')?.click(),
  onReady: () => {
    host.dataset.ready = 'true'; status.textContent = '拖曳旋轉街角 · 滾輪縮放';
    controls.forEach(button => { button.disabled = false; });
    requestAnimationFrame(() => { const info = model.getInfo(); document.getElementById('study-info')!.textContent = `原創建築 / ${info.meshes} 個網格 · ${info.triangles.toLocaleString()} 個三角面`; });
  },
  onError: () => { status.textContent = '目前的瀏覽器無法顯示立體場景。仍可下載三視圖，或返回遊戲使用相容模式。'; },
});
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(button => button.addEventListener('click', () => {
  model.setView(button.dataset.view as CourtyardView);
  document.querySelectorAll('[data-view]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  status.textContent = `觀看${button.textContent} · ${button.dataset.view === 'perspective' ? '拖曳旋轉' : '正交立面'}`;
}));
const explode = document.getElementById('study-explode')!;
explode.addEventListener('click', () => { const next = explode.getAttribute('aria-pressed') !== 'true'; explode.setAttribute('aria-pressed', String(next)); explode.textContent = next ? '收回建築層次 −' : '展開建築層次 ＋'; model.setExploded(next); });
function download(url: string, name: string): void { const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); }
document.getElementById('study-png')!.addEventListener('click', () => { try { download(model.capturePng(), '陰影之下_街角.png'); status.textContent = '已保存目前角度的圖片。'; } catch { status.textContent = '圖片未能保存，請重新載入立體場景。'; } });
document.getElementById('study-glb')!.addEventListener('click', async event => {
  const button = event.currentTarget as HTMLButtonElement; button.disabled = true; status.textContent = '正在整理屋瓦、門窗與牆面…';
  try { const blob = await model.exportGLB(); const url = URL.createObjectURL(blob); download(url, '陰影之下_街角.glb'); setTimeout(() => URL.revokeObjectURL(url), 30000); status.textContent = '已匯出組裝完成的模型，可匯入 Blender 等工具。'; }
  catch { status.textContent = '模型匯出失敗，可重新載入後再試。'; } finally { button.disabled = false; }
});
document.getElementById('study-help')!.addEventListener('click', event => { const button = event.currentTarget as HTMLButtonElement; const open = button.getAttribute('aria-expanded') !== 'true'; button.setAttribute('aria-expanded', String(open)); document.getElementById('study-notes')!.hidden = !open; });
window.addEventListener('pagehide', () => model.destroy(), { once: true });

document.getElementById('house-door')!.onclick=()=>visitHouse(getLocale()==='zh-Hans');
