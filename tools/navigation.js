function toolText(uk, en) {
  if (document.documentElement.lang === 'uk') return uk;
  return window.toolMessages?.[en] ?? en;
}

// Preserve the technical settings from the inspector across language changes.
function updateToolLinks() {
  const hash = location.hash.startsWith('#params=') ? location.hash : '';
  document.querySelectorAll('.languages a').forEach(link => { link.hash = hash; });
}
window.addEventListener('hashchange', updateToolLinks);
updateToolLinks();
