(() => {
  'use strict';
  const lang = document.documentElement.lang;
  const t = toolText;
  const $ = id => document.getElementById(id);
  const format = new Intl.NumberFormat(lang, { maximumSignificantDigits: 6 }).format;
  const mbps = t('Мбіт/с', 'Mbps');
  const gb = t('ГБ', 'GB');
  const drop = $('drop');
  const input = $('file');
  const report = $('report');
  const fields = report.querySelector('dl');
  const quest = $('check-quest');
  const questPath = quest.getAttribute('href');
  let generation = 0;

  function clearReport() {
    generation++;
    quest.setAttribute('href', questPath);
    input.value = '';
    report.hidden = true;
    fields.replaceChildren();
    $('filename').textContent = $('status').textContent = $('feedback').textContent = '';
  }

  function field(key, value) {
    const row = document.createElement('div');
    const label = document.createElement('dt');
    const data = document.createElement('dd');
    label.textContent = key;
    data.textContent = value || t('Немає даних', 'Unknown');
    row.append(label, data);
    fields.append(row);
  }

  async function inspect(files) {
    const file = files[0];
    const count = files.length;
    clearReport();
    const current = generation;
    if (count !== 1 || !/\.(mp4|mov|m4v)$/i.test(file.name)) {
      $('status').textContent = t('Виберіть один файл MP4, MOV або M4V.', 'Choose one MP4, MOV or M4V file.');
      return;
    }
    $('status').textContent = t('Читаємо метадані…', 'Reading metadata…');
    let video;
    try {
      video = await inspectVideo(file);
    } catch {
      if (current === generation) $('status').textContent = t('Не вдалося прочитати файл. Виберіть його ще раз.', 'Cannot read this file. Try selecting it again.');
      return;
    }
    if (current !== generation) return;
    const { width, height, duration, fps, codec, projection, stereo, audioCodec } = video;
    if (!width || !height) {
      $('status').textContent = t('Не вдалося знайти відеодоріжку. Перевірте формат і цілісність файлу.', 'Could not read a video track. Check the file format and integrity.');
      return;
    }
    $('status').textContent = '';
    $('filename').textContent = file.name;
    const missing = t('Мітку не знайдено', 'Tag not found');
    field(t('Проєкція', 'Projection'), {
      equirectangular: t('Еквідистантна (ERP)', 'Equirectangular'),
      cubemap: t('Кубічна проєкція', 'Cubemap'), mesh: t('Сітка', 'Mesh')
    }[projection] || missing);
    field(t('Стереоформат', 'Stereo layout'), {
      mono: t('Моно', 'Mono'), sbs: t('Поруч (SBS)', 'Side by side (SBS)'), tb: t('Одне над одним (TB)', 'Top / bottom (TB)')
    }[stereo] || missing);
    field(t('Роздільна здатність', 'Resolution'), width + ' × ' + height);
    field(t('Відеокодек', 'Video codec'), codec);
    field(t('Аудіоформат', 'Audio format'), audioCodec === 'mp4a'
      ? t('mp4a (зазвичай AAC)', 'mp4a (usually AAC)') : audioCodec);
    field(t('Середня частота кадрів', 'Average frame rate'), fps && format(fps) + ' fps');
    field(t('Тривалість', 'Duration'), duration && format(duration) + t(' с', ' s'));
    field(t('Розмір файлу', 'File size'), file.size >= 1e9 ? format(file.size / 1e9) + ' ' + gb : format(file.size / 1e6) + t(' МБ', ' MB'));
    const bitrate = duration && file.size * 8 / duration / 1e6;
    field(t('Загальний бітрейт (середній)', 'Average total bitrate'), bitrate && format(bitrate) + ' ' + mbps);
    report.hidden = false;
    // Keep technical settings in the URL fragment, never include the filename.
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({width, height, fps, bitrate})) {
      if (Number.isFinite(value) && value > 0) params.set(key, String(value));
    }
    if (['H.264', 'H.265', 'AV1'].includes(codec)) params.set('codec', codec);
    quest.setAttribute('href', questPath + '#params=' + params);
    $('filename').focus();
  }

  $('choose').onclick = () => input.click();
  input.onchange = () => { if (input.files.length) inspect(input.files); };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = e => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('over'); };
  drop.ondrop = e => {
    e.preventDefault();
    drop.classList.remove('over');
    inspect(e.dataTransfer.files);
  };
  $('clear').onclick = () => { clearReport(); $('choose').focus(); };
  $('copy').onclick = async () => {
    const current = generation;
    const rows = Array.from(fields.children, row => row.firstChild.textContent + ': ' + row.lastChild.textContent);
    try {
      await navigator.clipboard.writeText([$('filename').textContent, ...rows].join('\n'));
      if (current === generation) $('feedback').textContent = t('Скопійовано', 'Copied');
    } catch {
      if (current === generation) $('feedback').textContent = t('Виділіть і скопіюйте текст вручну.', 'Select and copy the text manually.');
    }
  };
})();
