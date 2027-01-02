import type { CourtyardHandle } from './visual/courtyard-scene';

/** Entry decoration is optional: it never owns loading, saves or game controls. */
let gate:CourtyardHandle|undefined;
export function approachDoor(open:()=>void){
  if(gate && !document.getElementById('gate-scene')?.hidden)gate.enterDoor(open);
  else open();
}
export function mountGateVisual(): () => void {
  const host = document.getElementById('gate-scene');
  let handle: CourtyardHandle | undefined;
  let disposed = false;
  const dispose = () => { disposed = true; handle?.destroy(); gate=handle=undefined; };
  if (!host || new URLSearchParams(location.search).get('renderer') === 'canvas') return dispose;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting) || disposed) return;
    observer.disconnect();
    void import('./visual/courtyard-scene').then(({ mountCourtyard }) => {
      if (disposed || !host.isConnected) return;
      gate = handle = mountCourtyard(host, {
        interactive: true,
        onEnter:()=>document.getElementById('house-entry')?.click(),
        onReady: () => { host.dataset.ready = 'true'; },
        onError: () => { host.dataset.ready = 'false'; host.dataset.fallback = 'true'; },
      });
    }).catch(() => { if (!disposed) host.dataset.fallback = 'true'; });
  });
  observer.observe(host);
  window.addEventListener('pagehide', dispose, { once: true });
  return () => { observer.disconnect(); window.removeEventListener('pagehide', dispose); dispose(); };
}
