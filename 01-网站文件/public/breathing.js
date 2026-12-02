/* Optional, non-clinical breathing pause. No recording, storage or analytics. */
function mountMindGuardBreathing({host, openButton, returnTarget} = {}) {
  if (!host) return {start(){}, pause(){}, resume(){}, stop(){}, dispose(){}, getState(){ return {state:'unavailable'}; }};
  if (host.__mindGuardBreathing) return host.__mindGuardBreathing;
  const find = id => host.querySelector('#' + id);
  const startButton = find('mg-breath-start');
  const pauseButton = find('mg-breath-pause');
  const stopButton = find('mg-breath-stop');
  const cue = find('mg-breath-cue');
  const visualLabel = host.querySelector('.mg-breath-visual-label');
  const returnButton = find('mg-breath-return');
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const totalMs = 60000;
  const inMs = 4000;
  const cycleMs = 10000;
  let state = 'idle';
  let elapsedMs = 0;
  let startedAt = 0;
  let frame = null;
  let disposed = false;
  let phase = 'ready';
  const listeners = [];

  function listen(target, type, listener) {
    target?.addEventListener(type, listener);
    if (target) listeners.push(() => target.removeEventListener(type, listener));
  }

  function setCue(message) {
    if (cue.textContent !== message) cue.textContent = message;
  }

  function syncButtons() {
    host.dataset.breathState = state;
    host.dataset.breathPhase = phase;
    startButton.disabled = state === 'running' || state === 'paused';
    startButton.textContent = state === 'complete' || state === 'stopped' ? 'Start another pause' : 'Start a breathing pause';
    pauseButton.disabled = state !== 'running' && state !== 'paused';
    pauseButton.textContent = state === 'paused' ? 'Resume' : 'Pause';
    stopButton.disabled = state !== 'running' && state !== 'paused';
  }

  function drawBreath() {
    const withinCycle = elapsedMs % cycleMs;
    const nextPhase = withinCycle < inMs ? 'in' : 'out';
    const progress = nextPhase === 'in' ? withinCycle / inMs : (withinCycle - inMs) / (cycleMs - inMs);
    const eased = .5 - Math.cos(progress * Math.PI) / 2;
    const scale = nextPhase === 'in' ? .72 + .28 * eased : 1 - .28 * eased;
    host.style.setProperty('--breath-scale', scale.toFixed(4));
    if (phase !== nextPhase) {
      phase = nextPhase;
      host.dataset.breathPhase = phase;
      visualLabel.textContent = phase === 'in' ? 'Gently in' : 'Gently out';
      if (state === 'running') setCue(phase === 'in' ? 'Breathe in gently.' : 'Breathe out gently.');
    }
  }

  function cancelFrame() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }

  function finish() {
    cancelFrame();
    elapsedMs = totalMs;
    state = 'complete';
    phase = 'rest';
    visualLabel.textContent = 'At your pace';
    host.style.setProperty('--breath-scale', '.72');
    setCue('Return to your own breathing.');
    syncButtons();
  }

  function tick(now) {
    if (disposed || state !== 'running') return;
    elapsedMs = Math.min(totalMs, Math.max(0, now - startedAt));
    if (elapsedMs >= totalMs) { finish(); return; }
    drawBreath();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (disposed || state === 'running') return;
    if (document.hidden) return;
    cancelFrame();
    state = 'running';
    elapsedMs = 0;
    phase = 'ready';
    startedAt = performance.now();
    drawBreath();
    syncButtons();
    frame = requestAnimationFrame(tick);
  }

  function pause() {
    if (disposed) return;
    if (state === 'running') {
      elapsedMs = Math.min(totalMs, Math.max(0, performance.now() - startedAt));
      cancelFrame();
      drawBreath();
      state = 'paused';
      setCue('Paused. Breathe in your own way.');
      syncButtons();
    }
  }

  function resume() {
    if (disposed || state !== 'paused' || document.hidden) return;
    if (elapsedMs >= totalMs) { finish(); return; }
    state = 'running';
    startedAt = performance.now() - elapsedMs;
    phase = 'ready';
    drawBreath();
    syncButtons();
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (disposed) return;
    cancelFrame();
    state = 'stopped';
    elapsedMs = 0;
    phase = 'rest';
    host.style.setProperty('--breath-scale', '.72');
    visualLabel.textContent = 'At your pace';
    setCue('Stopped. Breathe in your own way.');
    syncButtons();
  }

  function updateMotionPreference() {
    host.dataset.reducedMotion = String(Boolean(motionQuery?.matches));
  }

  function open() {
    if (disposed) return;
    host.hidden = false;
    find('mg-breath-title').focus({preventScroll:true});
    host.scrollIntoView({block:'nearest', behavior:'auto'});
  }

  function returnToWriting() {
    pause();
    if (!returnTarget) return;
    returnTarget.focus({preventScroll:true});
    returnTarget.scrollIntoView({block:'nearest', behavior:'auto'});
  }

  listen(startButton, 'click', start);
  listen(pauseButton, 'click', () => state === 'paused' ? resume() : pause());
  listen(stopButton, 'click', stop);
  listen(openButton, 'click', open);
  listen(returnButton, 'click', returnToWriting);
  listen(document, 'visibilitychange', () => { if (document.hidden) pause(); });
  listen(window, 'pagehide', pause);
  if (motionQuery?.addEventListener) listen(motionQuery, 'change', updateMotionPreference);
  else if (motionQuery?.addListener) {
    motionQuery.addListener(updateMotionPreference);
    listeners.push(() => motionQuery.removeListener(updateMotionPreference));
  }
  if (!returnTarget) returnButton.hidden = true;
  updateMotionPreference();
  syncButtons();

  const controller = {
    start, pause, resume, stop,
    getState() { return {state, phase, elapsedMs, reducedMotion:Boolean(motionQuery?.matches)}; },
    dispose() {
      if (disposed) return;
      pause();
      disposed = true;
      cancelFrame();
      listeners.splice(0).forEach(remove => remove());
      state = 'disposed';
      startButton.disabled = true;
      pauseButton.disabled = true;
      stopButton.disabled = true;
      delete host.__mindGuardBreathing;
    },
  };
  host.__mindGuardBreathing = controller;
  return controller;
}

function disposeMindGuardBreathing(host) {
  (host || document.getElementById('take-a-breath'))?.__mindGuardBreathing?.dispose();
}
