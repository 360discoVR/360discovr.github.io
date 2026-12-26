const languageLinks = document.querySelectorAll('[data-language-switch]');

function updateLanguageLink() {
  for (const link of languageLinks) link.hash = window.location.hash;
}

window.addEventListener('hashchange', updateLanguageLink);
updateLanguageLink();
