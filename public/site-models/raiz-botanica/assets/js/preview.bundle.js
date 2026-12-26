/* Original HTML5 template; no external requests. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => {
    initBase();
    const controls=[...document.querySelectorAll('[data-filter]')];
    const items=[...document.querySelectorAll('[data-category]')];
    controls.forEach(button=>button.addEventListener('click',()=>{
      controls.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      items.forEach(item=>{item.hidden=button.dataset.filter!=='todos'&&item.dataset.category!==button.dataset.filter;});
    }));

  });
})();
