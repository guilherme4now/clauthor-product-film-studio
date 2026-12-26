/* Local preview, no network. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => { initBase(); });
})();
