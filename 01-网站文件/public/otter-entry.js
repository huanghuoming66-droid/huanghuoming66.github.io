/* Routes the visible mascot's choices to functional tools; never sends text. */
(() => {
  'use strict';
  for(const button of document.querySelectorAll('[data-otter-tool]'))button.addEventListener('click',()=>{
    if(document.querySelector('[data-panel="otter"]')?.hidden===false)window.MindGuardOtter?.open(button.dataset.otterTool);
  });
  document.addEventListener('mindguard:viewchange',event=>document.body.classList.toggle('otter-support-active',event.detail==='otter'||event.detail==='companion'));
  document.body.classList.toggle('otter-support-active',['otter','companion'].includes(location.hash.slice(1)));
})();

