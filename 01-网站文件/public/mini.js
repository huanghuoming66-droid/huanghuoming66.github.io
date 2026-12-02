/* Presentation shell only. All support routing and safety state remain in app.js. */
(() => {
  'use strict';
  const welcome = document.getElementById('mini-welcome');
  const core = document.getElementById('mini-core');
  const header = document.querySelector('.top');
  const sizeHeader = () => document.documentElement.style.setProperty('--mg-header-height', (header?.getBoundingClientRect().height || 70) + 'px');
  new ResizeObserver(sizeHeader).observe(header);
  sizeHeader();
  const deepLink = ['express', 'companion', 'otter', 'simulator', 'reflect', 'support', 'privacy', 'safety'].includes(location.hash.slice(1));

  function revealCore(destination, focus = true) {
    welcome.hidden = true;
    core.hidden = false;
    core.inert = false;
    document.body.classList.add('mini-entered');
    document.dispatchEvent(new CustomEvent('mindguard:entered'));
    if (!focus) return;
    const target = core.querySelector('[data-view="' + destination + '"]');
    target?.click();
    if (destination === 'express') {
      document.getElementById('main').focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  document.getElementById('mini-enter').addEventListener('click', () => revealCore('express'));
  document.getElementById('mini-welcome-help').addEventListener('click', () => revealCore('safety'));
  document.getElementById('mini-welcome-privacy').addEventListener('click', () => revealCore('privacy'));
  if (deepLink) revealCore(location.hash.slice(1), false);

  // The original application replaces its hash during initialization. Clear only
  // that initial hash while the welcome screen remains open, so a plain reload
  // starts at the welcome again. Explicit core links keep their normal behavior.
  if (!deepLink) window.addEventListener('load', () => {
    if (!welcome.hidden) history.replaceState(null, '', location.pathname + location.search);
  }, { once: true });

  window.addEventListener('hashchange', () => {
    if (welcome.hidden || !['express', 'companion', 'otter', 'simulator', 'reflect', 'support', 'privacy', 'safety'].includes(location.hash.slice(1))) return;
    revealCore(location.hash.slice(1), false);
  });
})();

