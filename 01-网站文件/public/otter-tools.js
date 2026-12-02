/* Optional page-local support. No network, identity, recording, or persistent storage. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root?.document)api.mount(root);
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  const stages=[
    'Notice where your feet meet the floor, or where your body meets the chair.',
    'Let your shoulders rest if that is comfortable. You do not need to change your breathing.',
    'Look around and quietly notice three things you can see. No need to name them here.',
    'Take your next ordinary breath. You can stop here or stay for a moment.'
  ];
  function createPause({now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onChange=()=>{}}={}){
    let state='idle',elapsed=0,started=0,timer=null,disposed=false;
    const elapsedNow=()=>Math.min(30000,elapsed+(state==='running'?Math.max(0,now()-started):0));
    const snapshot=()=>{const time=elapsedNow();return{state,elapsedMs:time,remainingSeconds:Math.max(0,Math.ceil((30000-time)/1000)),stageIndex:Math.min(3,Math.floor(time/8000))};};
    function clearTimer(){if(timer!==null){cancel(timer);timer=null;}}
    function emit(){onChange(snapshot());}
    function tick(){timer=null;if(disposed||state!=='running')return;if(elapsedNow()>=30000){elapsed=30000;state='done';emit();return;}emit();timer=schedule(tick,250);}
    function start(){if(disposed||state==='running')return;clearTimer();elapsed=0;started=now();state='running';emit();timer=schedule(tick,250);}
    function pause(){if(disposed||state!=='running')return;elapsed=elapsedNow();clearTimer();state=elapsed>=30000?'done':'paused';emit();}
    function resume(){if(disposed||state!=='paused')return;started=now();state='running';emit();timer=schedule(tick,250);}
    function stop(){clearTimer();elapsed=0;state='idle';if(!disposed)emit();}
    function dispose(){if(disposed)return;stop();disposed=true;clearTimer();}
    return{start,pause,resume,stop,dispose,getState:snapshot};
  }
  function makeDraft(situation,need=''){
    const detail=String(need).trim().slice(0,600);
    const finish=value=>/[.!?。！？]$/.test(value)?value:value+'.';
    const extra=detail?' '+finish(detail):'';
    const drafts={
      join:'Hi, is there room for me to join you?'+(detail?extra:' I could help with one small part.'),
      teacher:'Could I ask for help with this?'+(detail?extra:" I am not sure how to start. Could you go over the first step with me?"),
      disagree:'I have a different view.'+(detail?extra:' I would prefer a poster so we can show our ideas visually.')+' Could we find a way that works for both of us?',
      adult:'Could we talk somewhere quiet?'+(detail?extra:' Something at school has been difficult and I would like your support.')+' I would appreciate you listening and helping me work out one next step.'
    };
    return drafts[situation]||drafts.join;
  }
  function needsHumanSupport(text,analyze){
    // Supplemental demonstration cues cover plain safety phrases the inherited
    // emotion word-clue rules may miss. This is not a comprehensive assessment.
    const normalized=String(text).normalize('NFKC').replace(/[\u200b-\u200f]/g,'').replace(/[’‘]/g,"'");
    if(/\b(?:kill myself|end my life|want to die|hurt myself|suicid\w*|self[- ]harm|overdose|in immediate danger|someone is hurting me|being abused|hurt someone|kill someone)\b|自杀|自殺|自残|自殘|想死|伤害自己|傷害自己|有人正在打我|被虐待/i.test(normalized))return true;
    const finding=typeof analyze==='function'?analyze(normalized,'en'):null;
    return!!(finding?.safety?.requiresHumanReview||finding?.routing?.path==='C'||finding?.environment?.status==='reported');
  }
  async function copyDraft({field,status,clipboard,stillCurrent=()=>true}){
    const text=field.value.trim();
    if(!text){status.textContent='There is no draft to copy yet. Make a sentence or write your own first.';return false;}
    try{if(typeof clipboard?.writeText!=='function')throw Error('unavailable');await clipboard.writeText(text);if(stillCurrent())status.textContent='Draft copied. Nothing was sent. You decide whether to share it.';return true;}
    catch{if(!stillCurrent())return false;field.focus();field.select();status.textContent='Automatic copying is unavailable. The draft is selected so you can copy it using your device controls.';return false;}
  }
  function mount(win){
    const doc=win.document,$=id=>doc.getElementById(id),panel=$('otter-support');
    if(!panel)return null;
    let disposed=false,selected=null,generation=0;
    const body=panel.querySelector('.otter-grounding');
    const clock=createPause({onChange:s=>{
      body.dataset.state=s.state;
      $('otter-grounding-start').disabled=s.state==='running'||s.state==='paused';
      $('otter-grounding-start').textContent=s.state==='done'?'Try another short pause':'Start a short pause';
      $('otter-grounding-pause').disabled=!['running','paused'].includes(s.state);
      $('otter-grounding-pause').textContent=s.state==='paused'?'Resume':'Pause';
      $('otter-grounding-stop').disabled=s.state==='idle';
      const cue=s.state==='idle'?'Ready if you would like to try.':s.state==='paused'?'Paused. Your pace matters; continue only when you choose.':s.state==='done'?'This short pause is finished. You can stay here or choose another kind of support.':stages[s.stageIndex];
      if($('otter-grounding-cue').textContent!==cue)$('otter-grounding-cue').textContent=cue;
      $('otter-grounding-time').textContent=s.state==='done'?'A pause, with no score':s.remainingSeconds+' seconds';
    }});
    function open(tool){
      if(disposed||panel.hidden||!['settle','words'].includes(tool))return false;
      if(tool!=='settle')clock.pause();
      selected=tool;
      for(const id of ['settle','words']){$('otter-'+id).hidden=id!==tool;$('otter-choose-'+id).setAttribute('aria-pressed',String(id===tool));}
      $('otter-'+tool).scrollIntoView?.({block:'start',behavior:'auto'});
      return true;
    }
    function clear(){
      generation++;clock.stop();selected=null;
      for(const tool of ['settle','words']){$('otter-'+tool).hidden=true;$('otter-choose-'+tool).setAttribute('aria-pressed','false');}
      for(const id of ['otter-need','otter-draft'])$(id).value='';
      $('otter-situation').value='join';$('otter-draft-area').hidden=true;$('otter-copy-status').textContent='';
      $('otter-status').textContent='Support tools stopped and drafts cleared. You can choose again whenever you like.';
    }
    function onView(e){if(e.detail!=='otter')clock.pause();}
    function onVisibility(){if(doc.hidden)clock.pause();}
    function dispose(){if(disposed)return;clear();disposed=true;clock.dispose();doc.removeEventListener('mindguard:viewchange',onView);doc.removeEventListener('visibilitychange',onVisibility);}
    $('otter-choose-settle').addEventListener('click',()=>open('settle'));
    $('otter-choose-words').addEventListener('click',()=>open('words'));
    $('otter-clear').addEventListener('click',()=>{if(disposed)return;clear();$('otter-title').focus();});
    $('otter-grounding-start').addEventListener('click',()=>{if(!disposed&&!panel.hidden&&selected==='settle'&&!doc.hidden)clock.start();});
    $('otter-grounding-pause').addEventListener('click',()=>{if(disposed||panel.hidden||selected!=='settle'||doc.hidden)return;clock.getState().state==='paused'?clock.resume():clock.pause();});
    $('otter-grounding-stop').addEventListener('click',()=>{clock.stop();$('otter-status').textContent='The pause has stopped. There is nothing to finish.';});
    $('otter-words-form').addEventListener('submit',e=>{
      e.preventDefault();if(disposed||panel.hidden)return;
      const text=$('otter-need').value.trim().slice(0,600);
      if(needsHumanSupport(text,win.analyzeEmotions)){
        generation++;clock.pause();$('otter-draft').value='';$('otter-draft-area').hidden=true;
        $('otter-status').textContent='Ordinary writing support is paused. Please connect with a safe adult or the real-world help options.';
        win.mindguardRequestProtection?.();return;
      }
      generation++;$('otter-draft').value=makeDraft($('otter-situation').value,text);$('otter-draft-area').hidden=false;
      $('otter-copy-status').textContent='Here is a possible starting sentence. Read it and change anything you like.';$('otter-draft').focus();
    });
    $('otter-copy-draft').addEventListener('click',()=>{if(disposed||panel.hidden)return;const run=++generation;copyDraft({field:$('otter-draft'),status:$('otter-copy-status'),clipboard:win.navigator?.clipboard,stillCurrent:()=>!disposed&&generation===run});});
    $('otter-select-draft').addEventListener('click',()=>{if(disposed||panel.hidden)return;$('otter-draft').focus();$('otter-draft').select();$('otter-copy-status').textContent='Draft selected. Use your device controls to copy it. Nothing was sent.';});
    doc.addEventListener('mindguard:viewchange',onView);doc.addEventListener('visibilitychange',onVisibility);win.addEventListener('pagehide',dispose);
    clear();$('otter-status').textContent='';
    const api={open,dispose};win.MindGuardOtter=api;return api;
  }
  return{createPause,makeDraft,copyDraft,needsHumanSupport,mount};
});

