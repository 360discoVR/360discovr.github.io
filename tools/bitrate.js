(() => {
  'use strict';
  const lang = document.documentElement.lang;
  const t = toolText;
  const $ = id => document.getElementById(id);
  const format = new Intl.NumberFormat(lang, { maximumSignificantDigits: 6 }).format;
  const mbps = t('Мбіт/с', 'Mbps');
  const gb = t('ГБ', 'GB');

  function calculate() {
    const sizeMode = $('mode').value === 'size';
    $('rateLabel').hidden = !sizeMode;
    $('sizeLabel').hidden = sizeMode;
    const minutes = $('minutes').valueAsNumber;
    const amount = $(sizeMode ? 'rate' : 'size').valueAsNumber;
    const factor = minutes * 60 / 8000; // Mbps to decimal GB
    const result = sizeMode ? amount * factor : amount / factor;
    document.querySelector('#calculator output').value = minutes > 0 && result > 0 && Number.isFinite(result)
      ? '≈ ' + format(result) + ' ' + (sizeMode ? gb : mbps)
      : t('Введіть додатні числа', 'Enter positive numbers');
  }
  $('calculator').addEventListener('input', calculate);
  calculate();
})();
