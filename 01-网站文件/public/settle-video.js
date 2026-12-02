/* Optional same-origin videos. Loading metadata never starts playback or pauses music. */
(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  const settle=get('otter-settle'),panel=get('otter-support'),core=get('mini-core');
  if(!settle||!panel)return;
  const lifecycle=new AbortController(),players=[];
  let disposed=false,quietingAudio=false;
  const visible=()=>!document.hidden&&!settle.hidden&&!panel.hidden&&!core?.hidden&&!core?.inert;
  const listen=(node,event,fn)=>node?.addEventListener(event,fn,{signal:lifecycle.signal});
  const isVideoData=value=>typeof value==='string'&&value.startsWith('data:video/mp4;base64,');
  function sourceFor(config){
    const bundled=window.MindGuardBundledVideos?.[config.key];
    if(isVideoData(bundled))return bundled;
    if(config.key==='relex'&&isVideoData(window.MindGuardBundledVideo))return window.MindGuardBundledVideo;
    return config.path;
  }
  function unload(message=''){for(const player of players)player.unload(message);}
  function quietOtherAudio(current){
    try{get('take-a-breath')?.__mindGuardBreathing?.pause?.();}catch{}
    try{window.speechSynthesis?.cancel();}catch{}
    for(const media of document.querySelectorAll('audio,video'))if(media!==current){try{media.pause();}catch{}}
    const pause=get('otter-grounding-pause');
    if(panel.querySelector('.otter-grounding')?.dataset.state==='running'&&pause&&!pause.disabled){
      quietingAudio=true;try{pause.click();}finally{quietingAudio=false;}
    }
  }
  function createPlayer(config){
    const stage=get(config.prefix+'-stage'),load=get(config.prefix+'-load'),close=get(config.prefix+'-close');
    const status=get(config.prefix+'-status'),fallback=get(config.prefix+'-fallback');
    if(!stage||!load||!close||!status||!fallback)return;
    const mediaSource=sourceFor(config),holdKey='video:'+config.key;
    fallback.setAttribute('href',mediaSource);
    let video=null,mediaEvents=null,held=false;
    function releaseMusic(){if(!held)return;held=false;window.MindGuardMusic?.release(holdKey);}
    function unloadPlayer(message='',showFallback=false){
      const previous=video;video=null;mediaEvents?.abort();mediaEvents=null;
      if(previous){try{previous.pause();previous.removeAttribute('src');previous.load();}catch{}previous.remove();}
      releaseMusic();load.hidden=false;close.hidden=true;fallback.hidden=!showFallback;status.textContent=message;
    }
    listen(load,'click',()=>{
      if(disposed||video||!visible())return;
      const current=document.createElement('video');video=current;mediaEvents=new AbortController();
      current.id=config.prefix+'-player';current.controls=true;current.playsInline=true;current.preload='metadata';current.autoplay=false;
      current.setAttribute('playsinline','');current.setAttribute('aria-label',config.title);current.tabIndex=0;
      const on=(event,fn)=>current.addEventListener(event,()=>{if(video===current&&!disposed)fn();},{signal:mediaEvents.signal});
      on('play',()=>{
        if(!visible()){unloadPlayer();return;}
        if(!held){held=true;window.MindGuardMusic?.hold(holdKey,'Music paused for the video. Pause or close the video to enable Play music.');}
        quietOtherAudio(current);status.textContent='Video playing. You can pause or stop at any time.';
      });
      on('pause',()=>{releaseMusic();status.textContent='Video paused. Choose Play music below if you would like piano.';});
      on('ended',()=>{releaseMusic();status.textContent='Video finished. Choose Play music below if you would like piano.';});
      on('loadedmetadata',()=>{if(current.videoWidth>0&&current.videoHeight>0)stage.style.aspectRatio=current.videoWidth+' / '+current.videoHeight;});
      on('error',()=>unloadPlayer('The video could not load. Try Open video, or choose the short pause below.',true));
      current.src=mediaSource;stage.append(current);load.hidden=true;close.hidden=false;fallback.hidden=true;
      status.textContent='Use the player controls to start or pause. Nothing plays automatically.';current.focus({preventScroll:true});
    });
    listen(close,'click',()=>{unloadPlayer('Video closed. Choose Play music below if you would like piano.');load.focus();});
    players.push({unload:unloadPlayer,isLoaded:()=>Boolean(video),disable:()=>{load.disabled=true;}});
  }
  createPlayer({key:'relex',prefix:'mg-settle-video',title:'A moment to unwind',path:'media/relex.mp4'});
  createPlayer({key:'notAlone',prefix:'mg-empathy-video',title:'You\'re not alone',path:'media/you-are-not-alone.mp4'});
  if(!players.length)return;
  for(const id of ['otter-clear','otter-choose-words','otter-grounding-start','otter-grounding-stop'])listen(get(id),'click',()=>unload());
  listen(get('otter-grounding-pause'),'click',()=>{if(!quietingAudio&&panel.querySelector('.otter-grounding')?.dataset.state==='running')unload();});
  listen(document,'mindguard:viewchange',event=>{if(event.detail!=='otter')unload();});
  listen(document,'visibilitychange',()=>{if(document.hidden)unload();});
  const observer=new MutationObserver(()=>{if(!visible())unload();});
  for(const element of [settle,panel,core].filter(Boolean))observer.observe(element,{attributes:true,attributeFilter:['hidden','inert']});
  function dispose(){if(disposed)return;unload();disposed=true;lifecycle.abort();observer.disconnect();for(const player of players)player.disable();}
  listen(window,'pagehide',dispose);
  window.MindGuardPauseVideo={unload,dispose,isLoaded:()=>players.some(player=>player.isLoaded())};
})();

