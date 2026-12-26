/* Clauthor — local preview runtime; no network calls. */
(() => {
  const { onReady, initBase } = globalThis.ClauthorSitePreview;
  onReady(() => { initBase(); });
})();
