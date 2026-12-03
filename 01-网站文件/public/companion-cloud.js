/* AI-only companion. Provider credentials stay on the server; no simulated fallback. */
(() => {
  'use strict';
  if(window.MindGuardPreparedDemo?.enabled || window.MindGuardNaturalChat?.enabled)return;
  const byId = id => document.getElementById(id);
  const names = ['view','consent-card','chat','connection','connection-row','check','consent','consent-copy','start','messages','form','input','send','status','pause','clear','mode','role','scenario','safety','audio-consent','play','stop-audio','audio-status','provider-notice','provider-retention','provider-policy','rate-note','use-dialog','open-use','close-use','retry','limits','mic','voice-status','voice-dialog','voice-confirm','voice-cancel','conversation-tag','demo-note','brief'];
  const ui = Object.fromEntries(names.map(name => [name,byId('cloud-'+name)]));
  const badge=byId('companion-engine-badge');
  if (!Object.values(ui).every(Boolean)) return;
  let providerName='', transport='server', cooldownSeconds=0, cooldownUntil=0, cooldownTimer=null, ready=false, configBusy=false, busy=false, paused=false, disposed=false;
  let token=null, version=0, request=null, blockPractice=false, priority=1, lastSource='', messages=[], pauseKind=null;
  let pendingTicket=null;
  let utterance=null, releaseMusic=null, speechVersion=0;
  let speechQueue=[], speechText='';

  // Split mixed Chinese/English text into language-homogeneous segments so each
  // segment can be read with the matching voice. Punctuation and whitespace are
  // attached to the preceding segment to keep sentences natural.
  function splitByLanguage(text) {
    const segments=[];
    const han=/[\u3400-\u9fff]/;
    let buffer='', lang=null;
    const flush=()=>{ if(buffer.trim()) segments.push({text:buffer, lang:lang==='zh'?'zh-CN':'en-US'}); buffer=''; };
    for(const ch of text){
      const next=han.test(ch)?'zh':'en';
      if(lang===null){ lang=next; buffer=ch; continue; }
      // Keep punctuation / whitespace with the current segment; only switch on a new letter or Han char.
      const meaningful=han.test(ch)||/[A-Za-z0-9]/.test(ch);
      if(meaningful && next!==lang){ flush(); lang=next; buffer=ch; }
      else buffer+=ch;
    }
    flush();
    return segments;
  }

  function voiceFor(lang){
    try{
      const voices=(window.speechSynthesis.getVoices()||[]).filter(v=>navigator.onLine!==false||v.localService);
      const prefix=lang.slice(0,2).toLowerCase();
      return voices.find(v=>(v.lang||'').toLowerCase().replace('_','-').startsWith(prefix))||null;
    }catch{ return null; }
  }
  let voice=null;
  const canSpeak=Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const modelModes = new Set(['support','listen','roleplay']);

  function onCompanion() { return location.hash==='#companion' && !document.hidden; }
  const pendingMessage='The chat connection is not ready yet. Choose Retry connection. / 对话连接尚未就绪，请点击重试连接。';
  function secondsBounded(value) { const n=Number(value);return Number.isFinite(n) && n>0 ? Math.min(86400,Math.ceil(n)) : 0; }
  function stopCooldownTimer() { if(cooldownTimer!==null)clearTimeout(cooldownTimer);cooldownTimer=null; }
  function renderRate() {
    stopCooldownTimer();
    const remaining=Math.max(0,Math.ceil((cooldownUntil-Date.now())/1000));
    ui['rate-note'].hidden=cooldownSeconds===0 && remaining===0;
    const wait=remaining>=3600 ? Math.ceil(remaining/3600)+' hours' : remaining>=60 ? Math.floor(remaining/60)+'m '+remaining%60+'s' : remaining+'s';
    ui['rate-note'].textContent=remaining>0
      ? 'Free model service: wait '+wait+' before another model request. Safety support remains available.'
      : cooldownSeconds>0 ? 'Free model requests are at least '+cooldownSeconds+' seconds apart. Safety support remains available.' : '';
    if(remaining>0 && !disposed)cooldownTimer=setTimeout(()=>{cooldownTimer=null;renderRate();},1000);
  }
  function beginCooldown(seconds) { const bounded=secondsBounded(seconds);if(!bounded)return;cooldownUntil=Math.max(cooldownUntil,Date.now()+bounded*1000);renderRate(); }
  function releaseTicket(pending) {
    if (!pending || typeof pending.ticket!=='string' || pending.ticket.length>256) return;
    api('complete',{sessionToken:pending.sessionToken,ticket:pending.ticket,providerError:{status:0}},undefined,{keepalive:true}).catch(()=>{});
  }
  function abortRequest() { version++; request?.abort(); request=null;busy=false;const pending=pendingTicket;pendingTicket=null;releaseTicket(pending); }
  function stopAudio() {
    speechVersion++;
    if (utterance) { utterance.onend=null;utterance.onerror=null; }
    utterance=null;speechQueue=[];speechText='';releaseMusic?.();releaseMusic=null;
    try { window.speechSynthesis?.cancel(); } catch {}
    render();
  }
  function render() {
    ui.view.hidden=false;ui.chat.hidden=false;ui.view.setAttribute('data-session',token?'active':'waiting');
    if (badge) badge.textContent='MINDGUARD OTTER · AI COMPANION';
    const i18n=window.MindGuardI18n;
    const copy=(node,en,zh)=>{if(i18n&&i18n.write)i18n.write(node,en,zh);else if(node)node.textContent=en;};
    copy(ui['conversation-tag'],'Online AI chat','在线 AI 对话');
    ui['demo-note'].hidden=false;
    copy(ui['demo-note'],'Online AI · messages are sent to the model provider','在线 AI · 消息会发送给模型服务商');
    copy(ui.brief,'Otter uses an online language model. Use fictional examples without private information.','Otter 使用在线语言模型。请使用虚构例子，不要填写私人信息。');
    copy(ui['consent-copy'],"I have read the use and privacy notice and agree that my message will be sent to the model provider.",'我已阅读用途与隐私说明，同意将我的消息发送给模型服务商。');
    const label=window.MindGuardProviderLabel||'the configured model provider';
    const policy=window.MindGuardProviderPolicy||'#';
    const providerText=ready ? label+' generates replies through this site\'s server. Your message and recent chat context are sent to LongCat. ' : 'The AI service is not connected yet. When it is available, the service will be identified here before you start. ';
    ui['provider-notice'].textContent=providerText+'Otter can misunderstand you. It is not a person, therapist, or emergency service, and nobody monitors this conversation live.';
    ui['provider-retention'].textContent='The model provider applies its own data retention policies. Clearing this tab does not delete provider copies. Browser microphone recognition and read aloud are separate services with their own policies.';
    ui['provider-policy'].hidden=!ready;
    if(ready)ui['provider-policy'].setAttribute('href',policy);
    ui['consent-card'].hidden=Boolean(token);
    // Connection errors belong in the status row, never in an editable message draft.
    ui.input.placeholder=i18n?.text('Write in English or Chinese…','可以用中文或英文输入…')||'Write in English or Chinese…';
    ui.input.setAttribute('translate','no');
    ui.start.disabled=disposed || !ready || busy || Boolean(token) || !ui.consent.checked;
    ui.consent.disabled=busy;ui.check.disabled=configBusy || busy;
    ui.retry.hidden=ready && !ui.connection.textContent.trim();ui.retry.disabled=configBusy || busy;
    ui['connection-row'].hidden=!ui.connection.textContent.trim() && ui.retry.hidden && !configBusy;
    const unavailable=disposed || !ready || !token || paused || busy;
    ui.input.disabled=unavailable;ui.send.disabled=unavailable || Boolean(voice?.active) || ui.input.value.length>1500;
    ui.pause.disabled=disposed || !token;ui.pause.textContent=paused?'Resume chat':'Pause chat';
    ui.pause.setAttribute('aria-pressed',String(paused));
    ui.mode.disabled=unavailable;ui.role.disabled=unavailable || blockPractice;ui.scenario.disabled=unavailable;
    for (const option of ui.mode.options || []) if (['roleplay'].includes(option.value)) option.disabled=blockPractice;
    ui.safety.hidden=!blockPractice;
    ui.play.disabled=unavailable || Boolean(voice?.active) || !canSpeak || !ui['audio-consent'].checked || !messages.some(item=>item.role==='assistant') || Boolean(utterance);
    ui['stop-audio'].disabled=!utterance;
    voice?.sync();
    renderRate();
  }
  async function api(endpoint,body,signal) {
    if(endpoint==='session')return {ready:true,sessionToken:crypto.randomUUID()};
    if(endpoint==='clear')return {ok:true};
    const headers=endpoint==='config'?{}:{'Content-Type':'application/json'};
    if(window.MindGuardAccessToken)headers['X-MindGuard-Access']=window.MindGuardAccessToken;
    const history=[];let historyChars=0;
    for(const item of messages.filter(item=>['user','assistant'].includes(item.role)&&item.source!=='welcome').slice(-24).reverse()){
      if(historyChars+item.text.length>40000)break;
      history.unshift({role:item.role,content:item.text});historyChars+=item.text.length;
    }
    const payload=endpoint==='message'?{
      messages:history,
      mode:body.mode,role:body.role,scenarioId:body.scenarioId,language:window.MindGuardI18n?.mode||'en'
    }:undefined;
    const response=await fetch(endpoint==='config'?'api/config':'api/chat',{method:endpoint==='config'?'GET':'POST',credentials:'omit',cache:'no-store',headers,body:payload?JSON.stringify(payload):undefined,signal});
    let data={};try{data=await response.json();}catch{}
    if(!response.ok){const error=new Error(data.error?.message||'Online request failed.');error.status=response.status;error.code=data.error?.code;throw error;}
    if(endpoint==='config')window.dispatchEvent(new CustomEvent('mindguard:config',{detail:data}));
    return data;
  }
  function errorText(error) {
    if(error.name==='AbortError')return 'This request was paused. No late reply will be added.';
    if(error.code==='ORIGIN_NOT_ALLOWED')return 'The website address does not match the backend configuration. The site owner needs to update it. / 网站地址与后台配置不一致，需要网站所有者更新配置。';
    if(error.code==='researcher_age_required' || error.code==='guardian_verification_unavailable')return 'This model connection is unavailable for ages 13–15. You can still explore support options.';
    if(error.code==='ACCESS_REQUIRED')return 'Enter the site passphrase under Install & offline. / 请在安装与离线中输入网站口令。';
    if(error.status===401 || error.status===410)return 'This online session has ended. Clear and exit, then start a new conversation.';
    if(error.status===429)return 'The free AI service is busy or out of quota. Your draft is kept. Try again later.';
    if(error.code==='connection_changed')return 'The model service changed. Clear and exit, review the updated notice, and start a new conversation. Your draft is still here.';
    if(error.status===409)return 'This session cannot continue that request. Wait for a reply, or clear and exit to start again.';
    if(error.status===422)return 'That response could not pass the safety check. No model reply was added. You can choose support from a real person.';
    if(error.status===403)return 'AI chat is unavailable for this selection. Review the notice or choose support from a real person.';
    return 'LongCat could not answer. Your draft is kept. Check the network and backend, then try again. / 龙猫未能回复，草稿已保留，请检查网络与后台。';
  }
  function append(role,text,{source='longcat'}={}) {
    const item=document.createElement('div');item.className='companion-message '+(role==='user'?'from-you':'from-companion')+(role==='note'?' cloud-session-note':'');
    const speaker=document.createElement('strong');speaker.className='companion-speaker';
    speaker.textContent=role==='user'?'You':source==='welcome'?'Otter':role==='note'?'Session note':source==='safety'?'Safety support':ui.mode.value==='roleplay'?'Otter · AI role-play':'MindGuard Otter · online AI';
    const words=document.createElement('p');words.textContent=text;item.append(speaker,words);ui.messages.append(item);
    messages.push({role,text,source});if(messages.length>32){messages.shift();ui.messages.firstElementChild?.remove();}
    ui.messages.scrollTop=messages.length===1?0:ui.messages.scrollHeight;
  }
  function showWelcome() {
    messages=[];ui.messages.replaceChildren();
    append('assistant',"Hi, I'm Otter. What's on your mind?",{source:'welcome'});
  }
  function clearServer(sessionToken,{keepalive=false}={}) { if(sessionToken)api('clear',{sessionToken},undefined,{keepalive}).catch(()=>{}); }
  function clear({keepalive=false}={}) {
    voice?.reset();
    if(ui['use-dialog'].open)ui['use-dialog'].close();
    const oldToken=token;abortRequest();stopAudio();stopCooldownTimer();cooldownUntil=0;token=null;paused=false;pauseKind=null;blockPractice=false;priority=1;lastSource='';messages=[];
    ui.messages.replaceChildren();ui.input.value='';ui.consent.checked=false;ui['audio-consent'].checked=false;ui.mode.value='support';
    ui['audio-status'].textContent='Read aloud is off.';ui.status.textContent='This online conversation has been cleared.';
    ui.connection.textContent=ready?'':pendingMessage;
    clearServer(oldToken,{keepalive});showWelcome();render();
  }
  async function checkConnection() {
    if(disposed || configBusy || busy)return;
    configBusy=true;ui.connection.textContent='Connecting… The service may take a moment to wake up. / 正在连接，服务唤醒可能需要一点时间。';render();
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),60000);
    try {
      const data=await api('config',undefined,controller.signal);if(disposed)return;
      ready=data.ready===true && data.provider==='LongCat' && (!data.accessRequired||Boolean(window.MindGuardAccessToken));
      providerName=ready ? data.provider : '';
      transport=ready && data.transport==='browser'?'browser':'server';
      cooldownSeconds=ready ? secondsBounded(data.limits?.cooldownSeconds) : 0;
      const daily=Number(data.limits?.dailyTurns),turns=Number(data.limits?.sessionTurns);
      ui.limits.textContent=Number.isInteger(daily)&&daily>0&&Number.isInteger(turns)&&turns>0 ? `Up to ${turns} turns per conversation and ${daily} turns per day across this site. Provider availability and quotas apply separately.` : '';
      ui.connection.textContent=ready
        ? ''
        : pendingMessage;
    }catch{
      // A failed status refresh is not proof that an established conversation stopped working.
      if(!ready){providerName='';transport='server';cooldownSeconds=0;}
      ui.connection.textContent=ready
        ? 'Could not refresh connection status. You can try sending again. / 暂时无法刷新连接状态，可以尝试继续发送。'
        : 'Could not check the connection. Choose Retry connection. / 暂时无法检查连接，请点击重试连接。';
    }
    finally{clearTimeout(timer);configBusy=false;render();}
  }
  async function start() {
    if(disposed || busy || token || !ready || !ui.consent.checked)return;
    busy=true;request=new AbortController();const ownVersion=++version,controller=request;
    const timer=setTimeout(()=>controller.abort(),20000);ui.connection.textContent='Opening chat…';render();
    try {
      const data=await api('session',{audience:'ages13-15',consent:true,fictional:true,language:'en'},controller.signal);
      if(disposed || ownVersion!==version || !onCompanion()){clearServer(data.sessionToken);return;}
      if(typeof data.sessionToken!=='string' || !data.sessionToken || data.ready!==true){clearServer(data.sessionToken);throw new Error('not_ready');}
      token=data.sessionToken;paused=false;pauseKind=null;ui.connection.textContent='';showWelcome();
      ui.status.textContent='Ready for your message. You can pause or clear this conversation.';render();ui.input.focus();
    }catch(error){if(ownVersion===version && !disposed)ui.connection.textContent=errorText(error);}
    finally{clearTimeout(timer);if(ownVersion===version){busy=false;request=null;render();}}
  }
  async function send(event) {
    event.preventDefault();if(disposed || !ready || !token || paused || busy || !onCompanion())return;
    if(voice?.active){ui['voice-status'].textContent='Choose Stop and review the text before sending.';return;}
    const text=ui.input.value.trim();if(!text){ui.status.textContent='Write a message, or pause here. Nothing needs to be sent.';return;}
    if(text.length>1500){ui.status.textContent='Keep this message under 1,500 characters.';return;}
    stopAudio();busy=true;request=new AbortController();const ownVersion=++version,controller=request,sessionToken=token;
    const timer=setTimeout(()=>controller.abort(),60000);
    if(messages.at(-1)?.role!=='user' || messages.at(-1)?.text!==text)append('user',text);
    ui.status.textContent='Waiting for the online reply…';render();
    try {
      const mode=modelModes.has(ui.mode.value)?ui.mode.value:'support';
      let data=await api('message',{sessionToken,message:text,mode,role:ui.role.value,scenarioId:ui.scenario.value},controller.signal);
      if(disposed || ownVersion!==version || sessionToken!==token || !onCompanion()){if(data.phase==='client_model')releaseTicket({sessionToken,ticket:data.ticket});return;}
      
      
      if(!data || disposed || ownVersion!==version || sessionToken!==token || !onCompanion())return;
      const expectedSource='longcat';
      if(typeof data.reply!=='string' || !data.reply.trim() || ![expectedSource,'safety'].includes(data.source))throw new Error('invalid_reply');
      lastSource=data.source;blockPractice=data.safety?.blockPractice===true;priority=Number(data.safety?.workflowPriority)||1;
      if(blockPractice && ['roleplay'].includes(ui.mode.value))ui.mode.value='support';
      ready=true;providerName='LongCat';ui.connection.textContent='';
      append('assistant',data.reply,{source:data.source});ui.input.value='';
      if(data.source==='hf-llama-demo')beginCooldown(secondsBounded(data.cooldownSeconds)||cooldownSeconds);
      ui.status.textContent=data.source==='safety'?'Independent safety guidance · ordinary practice is paused. This page cannot assess safety or contact anyone.':'AI reply received. You can correct it, change direction, or stop.';
      if(priority>=3)window.mindguardRequestProtection?.();
    }catch(error){if(ownVersion===version && !disposed){if(error.status===429 && error.retryAfterSeconds)beginCooldown(error.retryAfterSeconds);ui.status.textContent=errorText(error);}}
    finally{clearTimeout(timer);if(ownVersion===version){busy=false;request=null;render();}}
  }
  function pauseAway() {
    if(disposed || onCompanion())return;
    voice?.cancel();
    const pending=busy;abortRequest();stopAudio();
    if(token){if(!paused)pauseKind='navigation';paused=true;ui.status.textContent='Paused while you were away. Resume only when you choose.';}
    else if(pending)ui.connection.textContent='Opening was cancelled when you left. Review the notice and start again when ready.';
    render();
  }
  function readLatest() {
    if(ui.play.disabled)return;
    voice?.cancel();
    const latest=[...messages].reverse().find(item=>item.role==='assistant');if(!latest)return;
    window.MindGuardMascot?.stop?.();
    stopAudio();const ownSpeech=++speechVersion;
    try {
      speechText=latest.text;
      speechQueue=splitByLanguage(latest.text);
      if(!speechQueue.length)return;
      releaseMusic=window.MindGuardMusic?.holdForVoice();
      const finish=message=>{
        if(ownSpeech!==speechVersion)return;
        utterance=null;speechQueue=[];speechText='';releaseMusic?.();releaseMusic=null;
        ui['audio-status'].textContent=message;render();
      };
      const speakNext=()=>{
        if(ownSpeech!==speechVersion)return;
        if(!speechQueue.length){ finish('Read aloud finished.'); return; }
        const part=speechQueue.shift();
        utterance=new window.SpeechSynthesisUtterance(part.text);
        utterance.lang=part.lang;
        utterance.rate=part.lang==='zh-CN'?.95:.92;
        const chosen=voiceFor(part.lang);
        if(!chosen){finish('No matching Chinese/English voice is available. Install device voices or check internet. / 未找到对应中英文语音，请安装设备语音或检查网络。');return;}
        utterance.voice=chosen;
        utterance.onstart=()=>{if(ownSpeech===speechVersion)ui['audio-status'].textContent='Reading the latest reply. Stop audio is available. / 正在朗读，随时可以停止。';};
        utterance.onend=()=>{ if(ownSpeech===speechVersion)speakNext(); };
        utterance.onerror=()=>{ if(ownSpeech===speechVersion)finish('Read aloud could not finish. Check installed Chinese/English voices or internet. / 朗读失败，请检查中英文语音或网络。'); };
        render();window.speechSynthesis.speak(utterance);
      };
      const bilingual=new Set(speechQueue.map(s=>s.lang)).size>1;
      ui['audio-status'].textContent=bilingual?'Preparing Chinese and English voices… / 正在准备中英文语音…':'Preparing read aloud… / 正在准备朗读…';
      render();
      // Chrome may need voices to load before speaking; wait briefly when the list is empty.
      if(!(window.speechSynthesis.getVoices()||[]).length){
        let tries=0;
        const waitForVoices=()=>{
          if(ownSpeech!==speechVersion)return;
          if((window.speechSynthesis.getVoices()||[]).length||++tries>20){ speakNext(); return; }
          setTimeout(waitForVoices,100);
        };
        setTimeout(waitForVoices,100);
      } else speakNext();
    }catch{stopAudio();ui['audio-status'].textContent='Read aloud could not start. The text is still here.';}
  }
  function offerPractice({role,scenarioId,label='',openingDraft=''}={}) {
    const roles=new Set(['classmate','friend','teacher','group','newcomer','disagree','slow_reply']);
    if(disposed || busy || !onCompanion() || !roles.has(role) || typeof scenarioId!=='string' || !/^(?:0[1-9]|[12][0-9]|30)$/.test(scenarioId) || typeof label!=='string' || label.length>100 || typeof openingDraft!=='string' || openingDraft.length>400)return false;
    if(blockPractice || priority>1){ui.status.textContent='Practice is paused. Real-world support comes first.';return false;}
    voice?.cancel();
    // Opening a practice is an explicit return to Chat. Resume navigation pauses only.
    if(token&&paused&&pauseKind==='navigation'){paused=false;pauseKind=null;}
    ui.mode.value='roleplay';ui.role.value=role;ui.scenario.value=scenarioId;
    const kept=Boolean(ui.input.value.trim());if(!kept && openingDraft.trim())ui.input.value=openingDraft.trim();
    ui.status.textContent='Practice selected'+(label.trim()?': '+label.trim():'')+'. '+(paused?'Choose Resume chat, then Send when ready.':token?'Choose Send when you are ready.':'Read the privacy notice and choose Start, then Send when ready.')+(kept?' Your existing draft was kept.':' Nothing is sent automatically.');
    stopAudio();render();return true;
  }
  function openUse(){voice?.cancel();if(!ui['use-dialog'].open)ui['use-dialog'].showModal();}
  ui['open-use'].addEventListener('click',openUse);
  ui['close-use'].addEventListener('click',()=>ui['use-dialog'].close());
  ui['use-dialog'].addEventListener('close',()=>ui['open-use'].focus());
  ui.check.addEventListener('click',checkConnection);ui.retry.addEventListener('click',checkConnection);ui.start.addEventListener('click',start);ui.form.addEventListener('submit',send);
  ui.consent.addEventListener('change',render);ui['audio-consent'].addEventListener('change',stopAudio);
  ui.pause.addEventListener('click',()=>{if(!token)return;voice?.cancel();abortRequest();stopAudio();paused=!paused;pauseKind=paused?'manual':null;ui.status.textContent=paused?'Conversation paused. Your draft stays here.':'Conversation resumed. Nothing is sent until you choose Send.';render();});
  ui.clear.addEventListener('click',()=>{clear();ui.consent.focus();});
  ui.play.addEventListener('click',readLatest);ui['stop-audio'].addEventListener('click',()=>{stopAudio();ui['audio-status'].textContent='Read aloud stopped.';});
  ui.mode.addEventListener('change',()=>{voice?.cancel();if(!modelModes.has(ui.mode.value))ui.mode.value='support';if(blockPractice && ['roleplay'].includes(ui.mode.value))ui.mode.value='support';ui.status.textContent='Chat style changed. Your next message stays in this conversation.';stopAudio();render();});
  for(const name of ['role','scenario'])ui[name].addEventListener('change',()=>{voice?.cancel();ui.status.textContent='Context changed. Nothing is sent automatically.';stopAudio();});
  ui.input.addEventListener('input',render);
  document.addEventListener('mindguard:viewchange',pauseAway);window.addEventListener('hashchange',pauseAway);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseAway();});
  window.addEventListener('pagehide',()=>{clear({keepalive:true});voice?.dispose();disposed=true;});
  window.MindGuardCloud={clear,offerPractice,dispose(){clear();voice?.dispose();disposed=true;render();},getState(){return {engine:'cloud',ready,busy,paused,hasSession:Boolean(token),blockPractice,lastSource,voiceActive:Boolean(voice?.active)};}};
  voice=window.mountMindGuardChatVoice?.({input:ui.input,button:ui.mic,status:ui['voice-status'],dialog:ui['voice-dialog'],confirm:ui['voice-confirm'],cancel:ui['voice-cancel'],canStart:()=>!disposed&&ready&&Boolean(token)&&!paused&&!busy&&onCompanion(),beforeStart:()=>{stopAudio();window.MindGuardMascot?.stop?.();},onState:render,onDraft:render});
  window.addEventListener('mindguard:access',()=>{clear();checkConnection();});
  window.addEventListener('online',checkConnection);
  document.addEventListener('mindguard:languagechange',render);
  ui.consent.checked=false;ui['audio-consent'].checked=false;ui.input.value='';showWelcome();render();checkConnection();
})();


