(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const lang = document.documentElement.lang;
  const t = toolText;
  const message = $('name-message');
  const generated = $('new-name');
  const copy = $('copy-name');

  function generate() {
    const original = $('original-name').value.trim();
    const view = $('name-view').value;
    const eyes = $('name-eyes');
    const flat = view === '2D';
    if (flat) eyes.value = '';
    eyes.disabled = flat;
    const dot = original.lastIndexOf('.');
    const stem = original.slice(0, dot).replace(/(?:_(?:360|180|2D|SBS|OU|TB|LR))+$/i, '');
    const invalid = !stem.trim() || dot < 1 || !/^\.[a-z0-9]+$/i.test(original.slice(dot)) ||
      /[\\/:*?"<>|\x00-\x1f]/.test(original);
    copy.disabled = invalid;
    generated.value = invalid ? '' : stem + '_' + view + eyes.value + original.slice(dot);
    message.textContent = invalid ? t('Вкажіть назву з розширенням, без шляху.', 'Enter a filename with its extension, without a path.') : '';
  }

  copy.addEventListener('click', async () => {
    const name = generated.value;
    try {
      await navigator.clipboard.writeText(name);
      if (name === generated.value) message.textContent = t('Скопійовано', 'Copied');
    } catch {
      if (name === generated.value) message.textContent = t('Виділіть і скопіюйте назву вручну.', 'Select and copy the filename manually.');
    }
  });

  $('filename-generator').addEventListener('input', generate);
  generate();
})();
