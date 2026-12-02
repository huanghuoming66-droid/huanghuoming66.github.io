/* Small image movements only; the mascot is not a rigged or live 3D model. */
(() => {
  'use strict';
  const portrait=document.querySelector('.otter-home-portrait');
  const image=portrait?.querySelector('img');
  const home=portrait?.closest('.otter-home');
  const core=document.getElementById('mini-core');
  const panel=home?.closest('[data-panel]');
  if(!image || !home || !core || !panel)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const listeners=new AbortController(), options={signal:listeners.signal};
  let userPaused=false, inFrame=false, disposed=false;
  let audio=null, audioEvents=null, releaseVoice=null;
  const greeting=document.createElement('button');
  greeting.type='button';greeting.className='otter-greeting';
  greeting.setAttribute('aria-label','Say hello to the otter');
  image.before(greeting);greeting.append(image);
  const controls=document.createElement('div');controls.className='otter-motion-controls';
  const hint=document.createElement('p');hint.textContent='Tap the otter for a little hello.';
  const toggle=document.createElement('button');toggle.type='button';toggle.id='otter-motion-toggle';
  const status=document.createElement('p');status.className='otter-motion-status';
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const message=document.createElement('div');message.className='otter-greeting-message';message.hidden=true;
  const stop=document.createElement('button');stop.type='button';stop.className='otter-greeting-stop';stop.textContent='Stop voice';stop.hidden=true;
  controls.append(hint,toggle);home.after(controls);controls.after(message);message.append(status,stop);
  function stopGreeting(){
    const previous=audio;audio=null;audioEvents?.abort();audioEvents=null;
    if(previous){try{previous.pause();previous.removeAttribute('src');previous.load();}catch{}previous.remove();}
    const release=releaseVoice;releaseVoice=null;release?.();
    stop.hidden=true;greeting.setAttribute('aria-label','Say hello to the otter');
    greeting.title='Say hello';
  }
  function playGreeting(){
    if(disposed || document.hidden || core.hidden || core.inert || panel.hidden)return;
    message.hidden=false;status.textContent="You're not alone.";
    if(audio){stopGreeting();return;}
    // Keep this fixed recording out of an active microphone transcript.
    if(document.getElementById('voice-stop')?.disabled===false)return;
    document.dispatchEvent(new CustomEvent('mindguard:mascotvoice'));
    try{window.speechSynthesis?.cancel();}catch{}
    const current=document.createElement('audio');
    current.hidden=true;current.preload='none';current.autoplay=false;current.volume=.85;
    audio=current;audioEvents=new AbortController();
    const finish=()=>{if(audio===current)stopGreeting();};
    for(const event of ['pause','ended','error'])current.addEventListener(event,finish,{signal:audioEvents.signal});
    try{
      if(typeof window.MindGuardMusic?.holdForVoice==='function')releaseVoice=window.MindGuardMusic.holdForVoice();
      else{window.MindGuardPauseVideo?.unload();window.MindGuardMusic?.pause?.();}
      current.src=window.MindGuardGreetingAudio || 'audio/otter-greeting.mp3';
      home.append(current);stop.hidden=false;
      greeting.setAttribute('aria-label','Stop the otter greeting');greeting.title='Stop greeting';
      const playing=current.play();
      // A stopped clip cannot restart or affect a newer greeting when play settles late.
      playing?.then(()=>{
        if(audio!==current){try{current.pause();}catch{}return;}
        if(disposed || document.hidden || core.hidden || core.inert || panel.hidden)stopGreeting();
      },finish);
    }catch{finish();}
  }
  function sync(){
    const enabled=!userPaused && !reduced.matches;
    const visible=!disposed && inFrame && !document.hidden && !core.hidden && !core.inert && !panel.hidden;
    if(!visible)stopGreeting();
    greeting.dataset.running=String(enabled && visible);
    if(!enabled || !visible)greeting.classList.remove('otter-hello');
    toggle.disabled=disposed || reduced.matches;
    toggle.textContent=reduced.matches?'Motion reduced':userPaused?'Play animation':'Pause animation';
    toggle.setAttribute('aria-label',toggle.textContent);
    toggle.title=reduced.matches?'Your device prefers reduced motion. You can still tap for a greeting.':'';
  }
  toggle.addEventListener('click',()=>{userPaused=!userPaused;sync();},options);
  greeting.addEventListener('click',()=>{
    playGreeting();
    if(greeting.dataset.running!=='true')return;
    greeting.classList.remove('otter-hello');
    // Restart a single tap response without changing the idle breathing layer.
    void greeting.offsetWidth;
    greeting.classList.add('otter-hello');
  },options);
  stop.addEventListener('click',stopGreeting,options);
  greeting.addEventListener('animationend',()=>greeting.classList.remove('otter-hello'),options);
  const observer=new IntersectionObserver(entries=>{inFrame=entries[0].isIntersecting;sync();},{threshold:.1});
  observer.observe(greeting);
  const visibility=new MutationObserver(sync);visibility.observe(core,{attributes:true,attributeFilter:['hidden','inert']});visibility.observe(panel,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('mindguard:viewchange',()=>{stopGreeting();sync();},options);
  document.addEventListener('visibilitychange',sync,options);
  reduced.addEventListener('change',sync,options);
  function dispose(){
    if(disposed)return;disposed=true;inFrame=false;stopGreeting();sync();
    listeners.abort();observer.disconnect();visibility.disconnect();greeting.disabled=true;stop.disabled=true;
  }
  window.MindGuardMascot={stop:stopGreeting,dispose};
  window.addEventListener('pagehide',dispose,{once:true,signal:listeners.signal});
  sync();
})();
