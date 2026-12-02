/* Optional browser speech input. Audio never passes through MindGuard's server. */
(() => {
  'use strict';
  window.mountMindGuardChatVoice = function ({input,button,status,dialog,confirm,cancel,canStart,beforeStart,onState,onDraft,getLanguage}) {
    const Speech=window.SpeechRecognition || window.webkitSpeechRecognition;
    const supported=typeof Speech==='function',secure=window.isSecureContext!==false;
    let current=null,consented=false,disposed=false;
    const enabled=()=>!disposed && Boolean(canStart());
    const notice=text=>{status.textContent=text;status.hidden=!text;};
    function closeNotice(){if(dialog.open)dialog.close();}
    function sync(){
      if(current && !enabled()){cancelVoice();return;}
      button.disabled=disposed || !supported || !secure || (!current && !enabled()) || Boolean(current?.stopping);
      button.textContent=current?.stopping?'Finishing…':current?'Stop':'Speak';
      button.setAttribute('aria-label',current?'Stop voice input':'Speak your message');
      button.setAttribute('aria-pressed',String(Boolean(current)));
      button.title=!supported?'Speech recognition is unavailable. Use keyboard dictation or type.':!secure?'Open the HTTPS website to use voice input.':'Speak, review the text, then choose Send';
      confirm.disabled=!supported || !secure || !enabled();
    }
    function finish(session,text){
      if(current!==session)return;
      current=null;clearTimeout(session.timer);
      for(const name of ['onstart','onresult','onerror','onend'])session.recognition[name]=null;
      input.readOnly=session.wasReadOnly;
      session.release?.();
      if(text!==undefined)notice(text);
      sync();onState?.();
    }
    function abort(text){
      const session=current;if(!session)return;
      finish(session,text);
      try{session.recognition.abort();}catch{}
    }
    function cancelVoice(){closeNotice();abort('Voice input stopped. Review your draft before sending.');}
    function stop(){
      const session=current;if(!session || session.stopping)return;
      session.stopping=true;clearTimeout(session.timer);notice('Finishing voice input…');sync();onState?.();
      session.timer=setTimeout(()=>abort('Voice input stopped. Review your draft before sending.'),3000);
      try{session.recognition.stop();}catch{abort('Voice input stopped. Review your draft before sending.');}
    }
    function start(){
      if(!enabled() || !supported || !secure || current || !consented)return;
      let recognition;
      try{recognition=new Speech();recognition.lang=getLanguage?.()==='zh-CN'?'zh-CN':'en-US';recognition.continuous=true;recognition.interimResults=true;recognition.maxAlternatives=1;}
      catch{notice('Voice input could not start. Use keyboard dictation or type.');return;}
      const session={recognition,base:input.value,wasReadOnly:Boolean(input.readOnly),timer:null,release:null,heard:false,stopping:false};
      current=session;input.readOnly=true;
      try{beforeStart?.();session.release=window.MindGuardMusic?.holdForVoice();}
      catch{abort('Voice input could not start. Your draft is still here.');return;}
      notice('Allow microphone access in your browser to start speaking.');sync();onState?.();
      recognition.onstart=()=>{
        if(current!==session || session.stopping)return;
        if(!enabled()){cancelVoice();return;}
        clearTimeout(session.timer);notice(recognition.lang==='zh-CN'?'正在听。说完后选择 Stop，检查文字再发送。':'Listening… Speak in English, then choose Stop.');
        session.timer=setTimeout(stop,60000);
      };
      recognition.onresult=event=>{
        if(current!==session || disposed)return;
        if(!enabled()){cancelVoice();return;}
        let spoken='';
        for(let i=0;i<(event.results?.length||0);i++){const words=event.results[i]?.[0]?.transcript;if(typeof words==='string' && words.trim())spoken+=(spoken&&!/\s$/.test(spoken)?' ':'')+words.trim();}
        spoken=spoken.trim();if(!spoken)return;
        session.heard=true;
        input.value=session.base+(session.base&&!/\s$/.test(session.base)?'\n':'')+spoken;
        onDraft?.();
        if(input.value.length>1500)abort('Your draft is over 1,500 characters. Shorten it before sending; no words were removed.');
      };
      recognition.onerror=event=>{
        if(current!==session)return;
        const errors={
          'not-allowed':'Microphone access was denied. Allow it in browser settings, or type.',
          'service-not-allowed':'Speech recognition is unavailable here. Use keyboard dictation or type.',
          'audio-capture':'The microphone is unavailable. Check your device, or type.',
          network:'The speech service could not connect. Your draft is kept; you can type.',
          'no-speech':'No speech was detected. Try again when ready, or type.',
          'language-not-supported':'Speech recognition for this language is unavailable here. You can type.',
          aborted:'Voice input stopped. Your draft is kept.'
        };
        abort(errors[event.error]||'Voice input was interrupted. Your draft is kept.');
      };
      recognition.onend=()=>{if(current===session)finish(session,session.heard?'Review or edit the text, then choose Send.':'No words were recognized. You can try again or type.');};
      session.timer=setTimeout(()=>abort('The speech service did not start. Use keyboard dictation or type.'),12000);
      try{recognition.start();}catch{abort('Voice input could not start. Your draft is kept.');}
    }
    function click(){
      if(current){stop();return;}
      if(!enabled() || !supported || !secure)return;
      if(consented){start();return;}
      sync();
      if(typeof dialog.showModal!=='function'){notice('Voice input is unavailable here. Use keyboard dictation or type.');return;}
      if(!dialog.open)dialog.showModal();
    }
    function confirmVoice(){
      if(!dialog.open || !enabled() || !supported || !secure){closeNotice();return;}
      consented=true;closeNotice();start();
    }
    function cancelNotice(){closeNotice();button.focus();}
    function hidden(){if(document.hidden)cancelVoice();}
    function otherAudio(event){if(current && ['AUDIO','VIDEO'].includes(event.target?.tagName) && event.target.paused===false)cancelVoice();}
    button.addEventListener('click',click);confirm.addEventListener('click',confirmVoice);cancel.addEventListener('click',cancelNotice);
    document.addEventListener('visibilitychange',hidden);
    document.addEventListener('play',otherAudio,true);
    document.addEventListener('mindguard:mascotvoice',cancelVoice);
    if(!supported)notice('Voice input is unavailable in this browser. Use keyboard dictation or type.');
    else if(!secure)notice('Voice input needs the HTTPS website. You can still type.');
    sync();
    return {
      sync,cancel:cancelVoice,
      reset(){cancelVoice();consented=false;notice(!supported?'Voice input is unavailable in this browser. Use keyboard dictation or type.':!secure?'Voice input needs the HTTPS website. You can still type.':'');sync();},
      get active(){return Boolean(current);},get supported(){return supported&&secure;},
      dispose(){if(disposed)return;cancelVoice();disposed=true;sync();button.removeEventListener('click',click);confirm.removeEventListener('click',confirmVoice);cancel.removeEventListener('click',cancelNotice);document.removeEventListener('visibilitychange',hidden);document.removeEventListener('play',otherAudio,true);document.removeEventListener('mindguard:mascotvoice',cancelVoice);}
    };
  };
})();
