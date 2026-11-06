// Installable/offline glue (KEV-398). Page only: not in tools/load.js, and does nothing on file://,
// so opening index.html from disk behaves exactly as before.
// On http(s) it links manifest.webmanifest, registers sw.js and offers a quiet "Install app" item at the foot of the Home
// nav: Chrome/Edge/Android get the browser's install prompt (beforeinstallprompt); iPhone and iPad
// get the Share → Add to Home Screen steps. It never pops up by itself, hides once installed or
// running as the app, and "Don't show again" (or declining Chrome's prompt) hides it for good.
(function () {
  if (!/^https?:$/.test(location.protocol)) return;
  // Linked here rather than in index.html: on file:// Chrome logs a CORS error fetching a manifest.
  const link = document.createElement('link');
  link.rel = 'manifest'; link.href = 'manifest.webmanifest';
  document.head.appendChild(link);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }

  const KEY = 'seamAllowance.installHint';   // 'off' once dismissed; not one of the app's bagDesigner.* keys
  const get = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
  const off = () => { try { localStorage.setItem(KEY, 'off'); } catch (e) { /* private mode: hide for now */ } remove(); };
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (get() === 'off' || standalone()) return;

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let box = null, deferred = null;
  const remove = () => { if (box) box.remove(); box = null; };

  function show() {
    const nav = document.querySelector('.hubnav');
    if (box || !nav) return;
    box = document.createElement('div');
    box.className = 'install';
    box.innerHTML = '<button type="button" class="install-btn" aria-expanded="false">Install app</button>' +
      '<div class="install-tip" hidden><p>' + (ios
        ? 'Tap <b>Share</b> <span aria-hidden="true">⎙</span>, then <b>Add to Home Screen</b>.'
        : 'Use the browser menu’s <b>Install</b> or <b>Add to Home screen</b>.') +
      ' It opens on its own and works offline; designs stay in this browser.</p>' +
      '<button type="button" class="btn ghost sm" data-off>Don’t show again</button></div>';
    const btn = box.querySelector('.install-btn'), tip = box.querySelector('.install-tip');
    btn.addEventListener('click', async () => {
      if (deferred) {
        const p = deferred; deferred = null;
        p.prompt();
        const r = await p.userChoice.catch(() => null);
        if (r && r.outcome === 'dismissed') off(); else remove();
        return;
      }
      tip.hidden = !tip.hidden;
      btn.setAttribute('aria-expanded', String(!tip.hidden));
    });
    box.querySelector('[data-off]').addEventListener('click', off);
    nav.appendChild(box);
  }

  // Chrome/Edge/Android: keep the browser's own banner quiet and offer the prompt from the nav.
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show(); });
  window.addEventListener('appinstalled', remove);
  if (ios) (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', show) : show());
})();
