/* Explicit display languages. Selection stays in this tab; it never translates user drafts. */
(function(root){
  'use strict';
  let mode='en';const pairs=new Map(),copies=new Set(),options=new Map(),rendered=new WeakMap();
  const normal=s=>String(s||'').replace(/\s+/g,' ').trim();
  // Format authored English only. Chinese copy and user-written drafts stay literal.
  const english=s=>String(s||'').replace(/[\u2018\u2019\u02bc\uff07]/g,"'").replace(/[\u201c\u201d\uff02]/g,'"');
  function add(en,zh){if(en&&zh){pairs.set(normal(en),{en,zh});pairs.set(normal(zh),{en,zh});}}
  function write(node,en,zh){
    if(!node)return;const signature=mode+'\0'+en+'\0'+(zh||'');
    if(rendered.get(node)===signature&&node.firstElementChild?.classList.contains('mg-primary-copy'))return;
    node.replaceChildren();rendered.set(node,signature);
    const primary=document.createElement('span');primary.className='mg-primary-copy';primary.lang=mode==='zh'?'zh-CN':'en';primary.textContent=mode==='zh'?(zh||en):english(en);node.append(primary);
    if(mode==='dual'&&zh&&zh!==en){const secondary=document.createElement('span');secondary.className='mg-translation';secondary.lang='zh-CN';secondary.textContent=zh;node.append(secondary);}
  }
  function text(en,zh){return mode==='zh'?(zh||en):mode==='dual'&&zh?english(en)+' / '+zh:english(en);}
  function scan(){
    if(!document.body||typeof document.createTreeWalker!=='function')return;
    observer?.disconnect();
    for(const entry of [...copies]){if(!entry.node.isConnected){copies.delete(entry);continue;}write(entry.node,entry.en,entry.zh);}
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),found=[];let item;
    while(item=walker.nextNode()){
      const parent=item.parentElement;if(!parent||parent.closest('script,style,textarea,option,[data-mg-copy],[data-language-control],.companion-messages,.sim-log,[contenteditable]'))continue;
      const pair=pairs.get(normal(item.nodeValue));if(pair)found.push({item,...pair});
    }
    for(const {item,en,zh} of found){const wrap=document.createElement('span');wrap.dataset.mgCopy='';item.replaceWith(wrap);const entry={node:wrap,en,zh};copies.add(entry);write(wrap,en,zh);}
    for(const option of document.querySelectorAll('option')){
      if(option.closest('[data-language-control]'))continue;
      let entry=options.get(option),pair;
      if(!entry||entry.value!==option.textContent){pair=pairs.get(normal(option.textContent));if(pair)entry={pair,value:option.textContent};else entry=null;}
      if(entry){const value=text(entry.pair.en,entry.pair.zh);if(option.textContent!==value)option.textContent=value;entry.value=value;options.set(option,entry);}
    }
    for(const node of document.querySelectorAll('[placeholder],[aria-label],[title]')){
      if(node.closest('.companion-messages,.sim-log'))continue;
      for(const attribute of ['placeholder','aria-label','title']){
        const key='mg'+attribute.replace(/-/g,'')+'En',old=node.dataset[key],current=node.getAttribute(attribute),last=node.dataset[key+'Value'];
        let pair=current!==last?pairs.get(normal(current)):old?{en:old,zh:node.dataset[key+'Zh']}:pairs.get(normal(current));
        if(pair){node.dataset[key]=pair.en;node.dataset[key+'Zh']=pair.zh;const value=mode==='zh'?pair.zh:english(pair.en);node.dataset[key+'Value']=value;node.setAttribute(attribute,value);}
      }
    }
    observe();
  }
  let scheduled=false;
  const observer=typeof MutationObserver==='function'?new MutationObserver(()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;scan();});}):null;
  function observe(){observer?.observe(document.body,{childList:true,characterData:true,subtree:true});}
  function set(next){
    if(!['en','zh','dual'].includes(next))return;
    mode=next;root.MindGuardLanguageMode=mode;document.documentElement.lang=mode==='zh'?'zh-CN':'en';document.documentElement.dataset.language=mode;
    for(const control of document.querySelectorAll('[data-language-mode]'))control.value=mode;
    scan();document.dispatchEvent(new CustomEvent('mindguard:languagechange',{detail:{mode}}));
  }
  root.MindGuardI18n=Object.freeze({get mode(){return mode;},set,text,write,add,scan});root.MindGuardLanguageMode=mode;
  for(const [en,zh] of root.MindGuardLanguagePairs||[])add(en,zh);
  for(const control of document.querySelectorAll('[data-language-mode]'))control.addEventListener('change',()=>set(control.value));
  set('en');
})(window);
