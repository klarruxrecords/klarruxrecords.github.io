/* KLARRUX Records — GA4, basic opt-in consent.
   Set the public Measurement ID here after the label creates its Web data stream. */
(() => {
  'use strict';
  const id = 'G-FXYG0T7VM1'; // Public measurement identifier
  const enabled = false; // Enable only after privacy notice and consent checks are complete.
  if (!enabled || !/^G-[A-Z0-9]+$/.test(id)) return;
  const key = 'klarrux_analytics_consent_v1';
  let choice = null, started = false;
  try { choice = localStorage.getItem(key); } catch (_) {}
  const save = v => { choice = v; try { localStorage.setItem(key, v); } catch (_) {} };
  const disabledAds = {ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'};
  function start() {
    if (started) return;
    started = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
    window.gtag('consent', 'default', {...disabledAds, analytics_storage:'denied'});
    window.gtag('consent', 'update', {...disabledAds, analytics_storage:'granted'});
    window.gtag('js', new Date());
    window.gtag('config', id, {allow_google_signals:false, allow_ad_personalization_signals:false});
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(tag);
  }
  function stop() {
    window['ga-disable-' + id] = true;
    // Remove first-party GA cookies on this host where accessible.
    for (const pair of document.cookie.split(';')) {
      const name = pair.split('=')[0].trim();
      if (name === '_ga' || name.startsWith('_ga_')) {
        document.cookie = name + '=; Max-Age=0; path=/; SameSite=Lax; Secure';
        document.cookie = name + '=; Max-Age=0; path=/; domain=' + location.hostname + '; SameSite=Lax; Secure';
      }
    }
    if (started) location.reload();
  }
  if (choice === 'allow') start();
  const style = document.createElement('style');
  style.textContent = '.kr-consent{position:fixed;z-index:10000;bottom:16px;left:50%;transform:translateX(-50%);width:min(540px,calc(100% - 32px));padding:20px;background:#171a20;border:1px solid #555d68;border-radius:14px;color:#f2f2f2;box-shadow:0 10px 40px #0008;font:14px/1.5 system-ui,sans-serif}.kr-consent[hidden]{display:none}.kr-consent p{margin:8px 0 14px;color:#d4d7dc}.kr-consent button,.kr-privacy{font:inherit;cursor:pointer}.kr-consent button{padding:10px 14px;border-radius:8px;border:1px solid #707781;background:#242931;color:#fff}.kr-consent a{color:#eee;text-decoration:underline}.kr-consent-actions{display:flex;gap:8px;flex-wrap:wrap}.kr-privacy{background:none;border:0;color:inherit;text-decoration:underline;padding:4px 0}';
  document.head.appendChild(style);
  function init() {
    const box = document.createElement('section');
    box.className = 'kr-consent';
    box.setAttribute('aria-label','Analytics preferences');
    box.hidden = choice === 'allow' || choice === 'deny';
    box.innerHTML = '<strong>Privacy preferences</strong><p>Optional Google Analytics measures page visits and music-link clicks. Analytics cookies are only used if you allow them. Advertising personalization is disabled. You can change your choice at any time. <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google privacy policy</a>. <a href="/privacy/">Site privacy notice</a>.</p><div class="kr-consent-actions"><button type="button" data-choice="allow">Allow analytics</button><button type="button" data-choice="deny">Decline analytics</button></div>';
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-choice]');
      if (!b) return;
      save(b.dataset.choice);
      box.hidden = true;
      if (choice === 'allow') start(); else stop();
    });
    document.body.appendChild(box);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kr-privacy';
    button.textContent = 'Privacy preferences';
    button.addEventListener('click', () => {box.hidden = !box.hidden; if (!box.hidden) box.querySelector('button').focus();});
    (document.querySelector('footer') || document.body).appendChild(button);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();