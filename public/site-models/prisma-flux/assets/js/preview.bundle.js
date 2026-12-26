/* Original Clauthor template interactions; no network calls. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => {
    initBase();
    document.querySelectorAll('[data-chooser]').forEach(group=>{
      const controls=[...group.querySelectorAll('[data-choice]')];
      const panels=[...group.querySelectorAll('[data-choice-panel]')];
      controls.forEach(button=>button.addEventListener('click',()=>{
        const selected=button.dataset.choice;
        controls.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
        panels.forEach(p=>{p.hidden=p.dataset.choicePanel!==selected;});
      }));
    });
  });
})();
