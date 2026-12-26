/* Local catalogue filters. Works without remote APIs or purchases. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => {
    initBase();
    const buttons = [...document.querySelectorAll('[data-filter]')];
    const items = [...document.querySelectorAll('[data-category]')];
    const filter = (category) => {
      if (!buttons.some(button => button.dataset.filter === category)) return;
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
      items.forEach(item => { item.hidden = category !== 'todos' && item.dataset.category !== category; });
    };
    buttons.forEach(button => button.addEventListener('click', () => filter(button.dataset.filter)));
    document.querySelectorAll('[data-set-filter]').forEach(link => link.addEventListener('click', () => filter(link.dataset.setFilter)));
  });
})();
