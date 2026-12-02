/* One background player across all views. Autoplay is best effort; every pause is respected. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const audio = byId('mg-breath-audio'), core = byId('mini-core');
  const menu = byId('global-music'), dock = byId('music-dock');
  const tracks = byId('mini-music-track');
  const buttons = [byId('mini-music-toggle'), byId('mg-breath-music')].filter(Boolean);
  const sliders = [byId('mini-music-volume'), byId('mg-breath-volume')].filter(Boolean);
  const statuses = [byId('mini-music-status'), byId('mg-breath-music-status')].filter(Boolean);
  if (!audio || !core || !menu || !tracks || !buttons.length) return;
  const listeners = new AbortController(), options = {signal:listeners.signal};
  const holds = new Map(), allowedTracks = new Set([...tracks.options].map(option => option.value));
  let wanted = true, retryAutoplay = true, pending = false, generation = 0, disposed = false;
  let error = false, browserBlocked = false, pauseReason = '', selectedSource = tracks.value;
  const available = () => !disposed && !document.hidden && !core.hidden && !core.inert;
  const title = () => tracks.selectedOptions[0]?.textContent.trim() || 'Gentle piano';

  function render() {
    const playing = !audio.paused && !audio.ended;
    const label = pending ? 'Pause music' : playing ? 'Pause music' : 'Play music';
    const status = holds.size ? [...holds.values()].at(-1)
      : error ? 'Music could not start. Choose Play music to try again.'
      : pending ? 'Opening ' + title() + '…'
      : playing ? title() + (audio.volume === 0 ? ' · Volume is 0.' : ' · Playing')
      : browserBlocked ? 'Piano starts with your first interaction.'
      : pauseReason || title() + ' · Paused';
    for (const button of buttons) {
      button.textContent = label; button.disabled = disposed || holds.size > 0;
      button.setAttribute('aria-pressed', String(playing));
      button.setAttribute('aria-busy', String(pending));
    }
    tracks.disabled = disposed || holds.size > 0;
    for (const node of statuses) if (node.textContent !== status) node.textContent = status;
  }
  function interrupt() { ++generation; pending = false; audio.pause(); render(); }
  function pause(message = 'Music paused. Play whenever you like.') {
    wanted = false; retryAutoplay = false; browserBlocked = false; error = false;
    pauseReason = typeof message === 'string' ? message : 'Music paused. Play whenever you like.';
    interrupt();
  }
  async function play(automatic = false) {
    if (!available() || !wanted || holds.size || pending || !audio.paused) { render(); return; }
    const request = ++generation; pending = true; error = false; browserBlocked = false; pauseReason = ''; render();
    try {
      await audio.play();
      if (request !== generation) {
        if (!wanted || holds.size || disposed || document.hidden) audio.pause();
        return;
      }
      if (!wanted || !available() || holds.size) { audio.pause(); return; }
      retryAutoplay = false;
    } catch (cause) {
      if (request !== generation || disposed) return;
      browserBlocked = cause?.name === 'NotAllowedError';
      retryAutoplay = automatic && browserBlocked && wanted;
      error = !browserBlocked;
    } finally {
      if (request === generation) { pending = false; render(); }
    }
  }
  function toggle() {
    if (disposed || holds.size) return;
    if (pending || !audio.paused) { pause(); return; }
    wanted = true; retryAutoplay = false; play(false);
  }
  function attemptAutoplay() {
    const safetyOpen = globalThis.location?.hash === '#safety' || document.querySelector?.('[data-panel="safety"]')?.hidden === false;
    if (safetyOpen) { pause('Music paused while you find real-world help.'); return; }
    if (retryAutoplay && wanted && available()) play(true);
  }
  function setVolume(value) {
    const number = Number(value), percent = Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 18;
    audio.volume = percent / 100;
    for (const slider of sliders) { slider.value = String(percent); slider.setAttribute('aria-valuetext', percent + ' percent'); }
    render();
  }
  function hold(key, message = 'Music paused for other audio. Play whenever you like afterwards.') {
    holds.set(key, message); pause('Music paused. Choose Play music to continue.');
  }
  function release(key) { holds.delete(key); render(); }
  function holdForVoice() {
    window.MindGuardPauseVideo?.unload();
    const token = Symbol('voice'); hold(token, 'Music paused for voice. Finish or stop voice to enable Play music.');
    return () => release(token);
  }
  function dispose() {
    if (disposed) return;
    pause(); disposed = true; holds.clear(); listeners.abort(); dockObserver?.disconnect(); render();
  }
  for (const button of buttons) button.addEventListener('click', toggle, options);
  for (const slider of sliders) slider.addEventListener('input', () => setVolume(slider.value), options);
  tracks.addEventListener('change', () => {
    if (!allowedTracks.has(tracks.value)) { tracks.value = selectedSource; return; }
    const continuePlaying = wanted && (pending || !audio.paused || retryAutoplay);
    interrupt(); selectedSource = tracks.value; audio.src = selectedSource; audio.load();
    error = false; browserBlocked = false; wanted = continuePlaying;
    if (continuePlaying) play(false); else render();
  }, options);
  for (const type of ['play','playing','pause','ended','volumechange']) audio.addEventListener(type, () => {
    if ((type === 'play' || type === 'playing') && (!wanted || holds.size || disposed || document.hidden)) audio.pause();
    render();
  }, options);
  audio.addEventListener('error', () => { if (audio.error) { pause(); error = true; render(); } }, options);
  byId('mini-enter')?.addEventListener('click', attemptAutoplay, options);
  document.addEventListener('mindguard:entered', attemptAutoplay, options);
  document.addEventListener('mindguard:viewchange', event => {
    menu.open = false;
    if (event.detail === 'safety') pause('Music paused while you find real-world help.'); else render();
  }, options);
  function firstInteraction(event) {
    if (event.isTrusted === false || event.target?.closest?.('#music-dock, .mg-breath-music')) return;
    if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
    attemptAutoplay();
  }
  for (const type of ['pointerdown','click','keydown']) document.addEventListener(type, firstInteraction, options);
  document.addEventListener('click', event => { if (menu.open && !menu.contains(event.target)) menu.open = false; }, options);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
  }, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause('Music paused while you were away. Play whenever you like.'); }, options);
  window.addEventListener('pagehide', dispose, {once:true, signal:listeners.signal});
  const sizeDock = () => {
    if (dock && available()) document.documentElement.style.setProperty('--mg-music-height', Math.ceil(dock.getBoundingClientRect().height) + 'px');
  };
  const dockObserver = typeof ResizeObserver === 'function' && dock ? new ResizeObserver(sizeDock) : null;
  dockObserver?.observe(dock);
  document.addEventListener('mindguard:entered', sizeDock, options);
  window.MindGuardMusic = {holdForVoice,hold,release,pause,pauseFor:pause,dispose,refresh:render,isBlocked:()=>holds.size > 0,
    getState:()=>({playing:!audio.paused && !audio.ended,pending,wanted,retryAutoplay,blocked:browserBlocked,holds:holds.size,track:title(),volume:audio.volume})};
  if (!allowedTracks.has(selectedSource)) return;
  audio.src = selectedSource; audio.loop = true; setVolume(sliders[0]?.value || 18); render(); sizeDock(); attemptAutoplay();
})();
