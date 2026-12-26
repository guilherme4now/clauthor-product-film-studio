/* Original Clauthor demo: local filtering and option selection only. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => {
    initBase();
    const filters=[...document.querySelectorAll('[data-filter]')];
    const cards=[...document.querySelectorAll('[data-category]')];
    filters.forEach(button=>button.addEventListener('click',()=>{
      filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      cards.forEach(card=>{card.hidden=button.dataset.filter!=='todos'&&card.dataset.category!==button.dataset.filter;});
    }));
    const sizes=[...document.querySelectorAll('[data-size]')];
    const panels=[...document.querySelectorAll('[data-size-panel]')];
    sizes.forEach(button=>button.addEventListener('click',()=>{
      sizes.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      panels.forEach(panel=>{panel.hidden=panel.dataset.sizePanel!==button.dataset.size;});
    }));
  });
})();
