/* Installation, explicit media downloads and tab-only access configuration. */
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const status=get('mg-offline-status'), mediaStatus=get('mg-media-status'), install=get('mg-install');
  const mediaButton=get('mg-cache-media'), accessForm=get('mg-access-form'), access=get('mg-access'), voicesInfo=get('mg-voice-info');
  if (!status || !mediaButton) return;
  let registration, installPrompt, mediaBusy=false;
  function networkStatus() {
    if (!registration?.active) return;
    status.textContent = navigator.onLine
      ? 'Pages are saved for offline use. LongCat chat needs internet. / 页面已可离线使用，龙猫对话需要联网。'
      : 'You are offline. Saved pages and media are available; LongCat chat is unavailable. / 当前离线，可使用已保存的页面与媒体，龙猫对话不可用。';
  }
  function describeVoices() {
    if (!voicesInfo) return;
    if (!window.speechSynthesis) { voicesInfo.textContent='Read-aloud is unavailable in this browser. / 此浏览器不支持朗读。'; return; }
    const voices=window.speechSynthesis.getVoices()||[];
    const local=prefix=>voices.some(v=>v.localService&&String(v.lang).toLowerCase().startsWith(prefix));
    const found=[local('en')?'English / 英语':'',local('zh')?'Chinese / 中文':''].filter(Boolean);
    voicesInfo.textContent=found.length
      ? 'Local voices detected: '+found.join(', ')+'. Other voices may need internet. / 其他语音可能需要联网。'
      : 'No local Chinese/English voice is reported yet. Install device voices or use online speech. / 暂未检测到中英文本地语音，请安装设备语音或联网朗读。';
  }
  describeVoices();
  window.speechSynthesis?.addEventListener('voiceschanged',describeVoices);
  function inspectConfig(event){
    if(accessForm)accessForm.hidden=!event.detail?.accessRequired;
    if(event.detail?.accessRequired&&!window.MindGuardAccessToken){
      get('mg-package-settings').open=true;
      status.textContent='This site needs an access passphrase for AI chat. Enter it below. / AI 对话需要网站访问口令，请在下方填写。';
    }
  }
  window.addEventListener('mindguard:config',inspectConfig);
  accessForm?.addEventListener('submit',event=>{
    event.preventDefault();
    window.MindGuardAccessToken=access.value;
    access.value='';
    window.dispatchEvent(new Event('mindguard:access'));
    status.textContent='Passphrase set for this tab only. Check the Chat connection. / 口令仅在本标签页使用，请查看对话连接状态。';
  });
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;if(install)install.hidden=false;});
  window.addEventListener('appinstalled',()=>{installPrompt=null;if(install)install.hidden=true;status.textContent='MindGuard is installed. / MindGuard 已安装。';});
  install?.addEventListener('click',async()=>{
    if(!installPrompt)return;
    const prompt=installPrompt;installPrompt=null;install.hidden=true;
    await prompt.prompt(); await prompt.userChoice;
  });
  function contactWorker(type,onMessage) {
    return new Promise((resolve,reject)=>{
      const worker=navigator.serviceWorker.controller||registration?.active;
      if(!worker){reject(new Error('Offline worker is not ready.'));return;}
      const channel=new MessageChannel();
      let timeout;
      const finish=(error,result)=>{clearTimeout(timeout);channel.port1.close();error?reject(error):resolve(result);};
      const reset=()=>{clearTimeout(timeout);timeout=setTimeout(()=>finish(new Error('Offline download timed out.')),150000);};
      channel.port1.onmessage=event=>{
        reset();const data=event.data;onMessage?.(data);
        if(data.type==='media-error')finish(new Error(data.message));
        else if(data.type==='media-complete'||data.type==='media-status')finish(null,data);
      };
      reset();worker.postMessage({type},[channel.port2]);
    });
  }
  function showMedia(data) {
    if(data.type==='media-progress')mediaStatus.textContent=`Saving ${data.completed}/${data.total} files… / 已保存 ${data.completed}/${data.total} 个文件…`;
    else if(data.complete)mediaStatus.textContent='All bundled music and videos are saved offline. Browser storage may be cleared or evicted. / 随包音乐与视频已全部离线保存；浏览器清理空间后需重新保存。';
    else mediaStatus.textContent=`${data.completed}/${data.total} media files saved. Use Save music & videos before going offline. / 已缓存 ${data.completed}/${data.total} 个媒体文件，断网前请保存全部音视频。`;
  }
  mediaButton.addEventListener('click',async()=>{
    if(mediaBusy)return;mediaBusy=true;mediaButton.disabled=true;
    mediaStatus.textContent='Preparing media download… / 正在准备音视频下载…';
    try{await contactWorker('cache-media',showMedia);}
    catch(error){mediaStatus.textContent=error.message||'Media was not fully saved. Reconnect and try again. / 尚未全部保存，请联网重试。';}
    finally{mediaBusy=false;mediaButton.disabled=!registration?.active;}
  });
  if(location.protocol==='file:'){
    status.textContent='Direct file viewing cannot install or cache this app. Run Start MindGuard.cmd, or use the deployed HTTPS website. / 直接打开文件不能安装或缓存，请运行启动文件或访问部署后的 HTTPS 网站。';
    mediaButton.disabled=true;return;
  }
  if(!('serviceWorker'in navigator)||!window.isSecureContext){
    status.textContent='Offline installation requires HTTPS or localhost and a compatible browser. / 离线安装需要 HTTPS 或 localhost 及兼容浏览器。';mediaButton.disabled=true;return;
  }
  // The first adapter config request can finish before this script loads.
  // This read-only request guarantees the passphrase field is shown when needed.
  fetch('api/config',{cache:'no-store',credentials:'omit'}).then(response=>response.ok?response.json():null).then(detail=>{if(detail)inspectConfig({detail});}).catch(()=>{});
  mediaButton.disabled=true;
  navigator.serviceWorker.register('service-worker.js',{scope:'./',updateViaCache:'none'}).then(async result=>{
    registration=result;
    if(!registration.active){status.textContent='Saving pages for offline use… / 正在保存离线页面…';await navigator.serviceWorker.ready;}
    networkStatus();mediaButton.disabled=false;
    await contactWorker('media-status',showMedia);
  }).catch(()=>{status.textContent='Offline setup did not finish. Keep this page online and reload. / 离线准备未完成，请保持联网后刷新。';mediaButton.disabled=true;});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{networkStatus();mediaButton.disabled=!registration?.active;});
  window.addEventListener('online',networkStatus);window.addEventListener('offline',networkStatus);
})();
