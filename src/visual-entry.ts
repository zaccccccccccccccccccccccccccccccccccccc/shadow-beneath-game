import type { CourtyardHandle } from './visual/courtyard-scene';

/** Entry decoration is optional: it never owns loading, saves or game controls. */
export function mountGateVisual(): () => void {
  const host = document.getElementById('gate-scene');
  let handle: CourtyardHandle | undefined;
  let disposed = false;
  const dispose = () => { disposed = true; handle?.destroy(); handle = undefined; };
  if (!host || new URLSearchParams(location.search).get('renderer') === 'canvas') return dispose;
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting) || disposed) return;
    observer.disconnect();
    void import('./visual/courtyard-scene').then(({ mountCourtyard }) => {
      if (disposed || !host.isConnected) return;
      handle = mountCourtyard(host, {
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
