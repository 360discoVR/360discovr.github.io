// Preserve bookmarks from the original single-page toolkit.
function openBookmarkedTool() {
  for (const link of document.querySelectorAll('[data-legacy]')) {
    if (location.hash === '#' + link.dataset.legacy) {
      location.replace(link.href);
      return;
    }
  }
}
window.addEventListener('hashchange', openBookmarkedTool);
openBookmarkedTool();
