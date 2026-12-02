/* Practice prepares a fictional context for the same live AI chat.
 * The archived simulator contributes preset metadata only, never replies. */
(() => {
  'use strict';
  const catalog = window.MindGuardSimulator;
  const $ = id => document.getElementById(id);
  const panel = document.querySelector('[data-panel="simulator"]');
  if (!panel || !Array.isArray(catalog?.scenarios)) return;
  const contexts = {
    start: {role:'classmate',scenarioId:'05'},
    group: {role:'group',scenarioId:'07'},
    teacher: {role:'teacher',scenarioId:'24'},
    disagree: {role:'disagree',scenarioId:'10'}
  };
  const scenes = catalog.scenarios.filter(item => Object.prototype.hasOwnProperty.call(contexts,item.id));
  if (!scenes.length) return;
  const ui = Object.fromEntries(['setup','scenarios','setting-title','setting','consent','begin','state','status','exit','pause'].map(name => [name,$('sim-'+name)]));
  if (!Object.values(ui).every(Boolean)) return;
  let scenario = scenes[0].id, disposed = false;
  panel.classList.add('sim-ai-setup');
  ui.pause.hidden = true;
  function hideArchivedConversation() {
    ui.setup.hidden = false;
    for (const name of ['practice','debrief']) {
      const area = $('sim-'+name);
      if (area) area.hidden = true;
    }
  }
  function selectedScene() { return scenes.find(item => item.id===scenario) || scenes[0]; }
  function renderSetup() {
    hideArchivedConversation();
    const selected = selectedScene();
    ui['setting-title'].textContent = selected.title;
    ui.setting.textContent = selected.setting;
    ui.begin.disabled = disposed || !ui.consent.checked;
    ui.pause.disabled = true;
  }
  function announce(text) { ui.status.textContent=text;ui.state.textContent=text; }
  function clearChoice() {
    ui.consent.checked=false;
    ui.status.textContent='';
    ui.state.textContent='Choose a fictional situation. AI answers in Chat.';
    renderSetup();
  }
  function begin() {
    if (disposed || panel.hidden || !ui.consent.checked) return;
    const chat = Array.from(document.querySelectorAll('.tabs [data-view]')).find(button => button.dataset.view==='companion');
    if (!chat || typeof window.MindGuardCloud?.offerPractice!=='function') {
      announce('AI practice is not available right now. Please open Chat to check the connection.');
      return;
    }
    const selected = selectedScene();
    const context = contexts[selected.id];
    const openingDraft = selected.starters?.[0];
    if (!context || typeof openingDraft!=='string' || !openingDraft) {
      announce('This practice choice is unavailable. You can choose another situation or open Chat.');
      return;
    }
    let applied=false;
    try {
      // Use the existing navigation control so protection routing always wins.
      chat.click();
      applied = window.MindGuardCloud.offerPractice({
        role:context.role,scenarioId:context.scenarioId,label:selected.title,openingDraft
      })===true;
    } catch {}
    if (!applied) {
      announce('Practice could not open. Follow the current support options or pause here. Nothing has been sent.');
      return;
    }
    ui.consent.checked=false;
    ui.status.textContent='The fictional situation is prepared in Chat. Review the draft, then choose Send if you want to continue.';
    ui.state.textContent='Prepared in Chat · nothing sent automatically.';
    renderSetup();
  }
  ui.scenarios.replaceChildren();
  for (const [index,scene] of scenes.entries()) {
    const label=document.createElement('label');label.className='scenario-option';
    const input=document.createElement('input');input.type='radio';input.name='sim-scenario';input.value=scene.id;input.checked=index===0;
    const icon=document.createElement('span');icon.className='scenario-icon';icon.setAttribute('aria-hidden','true');icon.textContent=['👋','👥','🙋','💬'][index];
    const title=document.createElement('strong');title.textContent=scene.title;
    const subtitle=document.createElement('small');subtitle.textContent=scene.subtitle;
    input.onchange=()=>{if(disposed)return;scenario=scene.id;ui.consent.checked=false;ui.status.textContent='';renderSetup();};
    label.append(input,icon,title,subtitle);ui.scenarios.append(label);
  }
  ui.consent.onchange=renderSetup;
  ui.begin.onclick=begin;
  ui.exit.onclick=()=>{if(disposed)return;clearChoice();ui['setting-title'].focus();};
  document.addEventListener('mindguard:viewchange',event=>{
    document.body.classList.toggle('sim-active',event.detail==='simulator');
    if(event.detail==='simulator')renderSetup();
  });
  function dispose() { if(disposed)return;disposed=true;clearChoice();document.body.classList.toggle('sim-active',false); }
  window.MindGuardPractice={dispose};window.addEventListener('pagehide',dispose);
  clearChoice();document.body.classList.toggle('sim-active',!panel.hidden);
})();

