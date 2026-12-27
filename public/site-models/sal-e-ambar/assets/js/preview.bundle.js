/* Original Clauthor interactive preview — local controls only. */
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
 });
})();
