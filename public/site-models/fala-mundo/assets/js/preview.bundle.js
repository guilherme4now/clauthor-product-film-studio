/* Preview isolated; no requests or payment action. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => {
    initBase();
    const filters = [...document.querySelectorAll('[data-filter]')];
    const items = [...document.querySelectorAll('[data-category]')];
    filters.forEach(button => button.addEventListener('click', () => {
      filters.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      items.forEach(item => { item.hidden = button.dataset.filter !== 'todos' && button.dataset.filter !== item.dataset.category; });
    }));
  });
})();
