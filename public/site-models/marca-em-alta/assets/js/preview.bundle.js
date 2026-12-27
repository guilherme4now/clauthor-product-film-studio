/* Original Clauthor campaign template controls; all interactions are local. */
(() => {
 const {onReady,initBase}=globalThis.ClauthorSitePreview;
 onReady(()=>{
  initBase();
  document.querySelectorAll('[data-nc-catalog]').forEach(catalog=>{
   const choices=[...catalog.querySelectorAll('[data-nc-filter]')];
   const items=[...catalog.querySelectorAll('[data-nc-category]')];
   choices.forEach(button=>button.addEventListener('click',()=>{
    const filter=button.dataset.ncFilter;
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    items.forEach(item=>{item.hidden=filter!=='todos'&&item.dataset.ncCategory!==filter;});
   }));
  });
  document.querySelectorAll('[data-pop-picker]').forEach(picker=>{
   const buttons=[...picker.querySelectorAll('[data-pop-choice]')];
   const views=[...picker.querySelectorAll('[data-pop-view]')];
   buttons.forEach(button=>button.addEventListener('click',()=>{
    const current=button.dataset.popChoice;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    views.forEach(v=>{v.hidden=v.dataset.popView!==current;});
   }));
  });
 });
})();
