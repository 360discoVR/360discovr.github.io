(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const lang = document.documentElement.lang;
  const t = toolText;
  const format = new Intl.NumberFormat(lang).format;

  function plan() {
    const result = $('expo-result');
    const inputs = ['guests', 'time', 'spares', 'video', 'change'].map(key => $('expo-' + key));
    if (inputs.some(input => !input.validity.valid)) {
      result.value = t('Перевірте значення в полях', 'Check your input values');
      return;
    }
    const [guests, minutes, percent, video, change] = inputs.map(input => input.valueAsNumber);
    // Use hundredths of a minute so decimal input cannot cost a full session.
    const sessions = Math.floor(minutes * 100 / Math.round((video + change) * 100));
    if (!sessions) {
      result.value = t('Для одного сеансу бракує часу', 'Not enough time for one session');
      return;
    }
    const active = Math.ceil(guests / sessions);
    const spare = Math.ceil(active * percent / 100);
    result.value = t('Усього шоломів — ', 'Total headsets — ') + format(active + spare);
    const details = document.createElement('span');
    details.textContent = t('У роботі ', 'Active ') + format(active) + t(' · Резерв ', ' · Spare ') + format(spare)
      + t(' · Сеансів на шолом ', ' · Sessions per headset ') + format(sessions)
      + t(' · Місткість без резерву ', ' · Capacity excluding spares ') + format(active * sessions);
    result.append(details);
  }

  $('exhibition').addEventListener('input', plan);
  plan();
})();
