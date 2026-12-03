/* Background PWA support. The browser owns its native installation controls. */
(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  let accessForm;
  function inspectConfig(event) {
    if (!event.detail?.accessRequired) {
      accessForm?.remove();accessForm=undefined;
      return;
    }
    if (accessForm || window.MindGuardAccessToken) return;
    const host=get('cloud-consent-card')||get('cloud-chat');
    if (!host) return;
    const form=document.createElement('form');
    form.id='mg-access-form';form.className='cloud-access-form';form.autocomplete='off';
    const label=document.createElement('label');
    label.htmlFor='mg-access';label.textContent='Site access passphrase / 网站访问口令';
    const input=document.createElement('input');
    input.id='mg-access';input.type='password';input.autocomplete='off';input.maxLength=256;
    const button=document.createElement('button');
    button.type='submit';button.textContent='Continue / 继续';
    const note=document.createElement('p');
    note.className='small';
    note.textContent='Ask the site owner for the passphrase. Do not enter a LongCat API key. / 请向网站所有者获取口令，不要填写龙猫 API 密钥。';
    form.append(label,input,button,note);host.prepend(form);accessForm=form;
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if (!input.value) return;
      window.MindGuardAccessToken=input.value;input.value='';
      window.dispatchEvent(new Event('mindguard:access'));
      // The passphrase stays only in memory; the existing chat status reports errors.
      accessForm=undefined;form.remove();
    });
  }
  window.addEventListener('mindguard:config',inspectConfig);
  if (location.protocol==='file:') return;
  // The first chat-config event can arrive before this script loads.
  fetch('api/config',{cache:'no-store',credentials:'omit'})
    .then(response=>response.ok?response.json():null)
    .then(detail=>{if(detail)inspectConfig({detail});}).catch(()=>{});
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  // No install prompt interception or visible installation/offline panel.
  navigator.serviceWorker.register('service-worker.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
})();
