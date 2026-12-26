(() => {
  const $ = key => document.getElementById('quest-' + key);
  const t = toolText;
  const fields = ['codec', 'width', 'height', 'fps', 'bitrate', 'depth'];
  let request = 0;

  function check() {
    const model = $('model').value;
    const newer = model === '3' || model === '3S';
    const codec = $('codec').value;
    const width = $('width').valueAsNumber;
    const height = $('height').valueAsNumber;
    const fps = $('fps').valueAsNumber;
    const bitrate = $('bitrate').valueAsNumber;
    const warnings = [];
    let incomplete = false;
    if (!width || !height || !fps || !bitrate || fields.some(key => !$(key).validity.valid)) {
      warnings.push(t('Введіть додатні значення для розміру кадру, частоти та бітрейту.', 'Enter positive values for frame dimensions, frame rate and bitrate.'));
      incomplete = true;
    }
    if (width > 8192 || height > 4096) {
      warnings.push(t('Кадр виходить за межі 8192 × 4096. Спробуйте меншу роздільну здатність.', 'Frame exceeds 8192 × 4096. Try a smaller export.'));
    }
    const limit = width >= 7680 && (!newer || codec === 'H.264') ? 30 : 60;
    // Tolerate rounding in averaged frame rates such as 30.003 or 60.000001.
    if (fps > limit + .05) warnings.push(t('Спробуйте зменшити частоту до ', 'Try reducing the frame rate to ') + limit + (/^(ja|zh)/.test(document.documentElement.lang) ? ' fps。' : ' fps.'));
    if (bitrate > 120) warnings.push(t('Понад 120 Мбіт/с можливі затримки. Зменште бітрейт або перевірте локальне відтворення.', 'Above 120 Mbps playback may stutter. Lower the bitrate or test local playback.'));
    if (!codec) {
      incomplete = true;
      warnings.push(t('Виберіть кодек зі списку. Для інших кодеків оцінки немає.', 'Choose a listed codec. Other codecs are not assessed.'));
    } else if (codec === 'AV1' && !newer) {
      warnings.push(t('Для AV1 потрібен Quest 3 або 3S. Спробуйте H.265.', 'AV1 needs Quest 3 or 3S. Try H.265.'));
    } else if (codec === 'H.264') {
      if (!$('depth').value) {
        incomplete = true;
        warnings.push(t('Уточніть бітність H.264 у налаштуваннях експорту.', 'Check the H.264 bit depth in your export settings.'));
      } else if ($('depth').value === '10') {
        warnings.push(t('Замість 10-бітного H.264 виберіть H.265 або 8-бітний H.264.', 'Replace 10-bit H.264 with H.265 or 8-bit H.264.'));
      }
    }
    $('depth-field').hidden = codec !== 'H.264';
    $('summary').textContent = incomplete ? t('Уточніть параметри', 'Check the inputs') :
      warnings.length ? t('Є застереження', 'Review export settings') : t('У межах рекомендацій', 'Within guidelines');
    $('issues').replaceChildren(...warnings.map(warning => {
      const li = document.createElement('li');
      li.textContent = warning;
      return li;
    }));
  }

  function fill(values, name) {
    for (const key of fields) $(key).value = values[key] || '';
    $('source').textContent = values.width && values.height ? name :
      t('Не вдалося прочитати відео. Введіть параметри вручну.', 'Could not read this video. Enter settings manually.');
    check();
  }

  $('choose').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    $('file').value = '';
    const current = ++request;
    $('source').textContent = t('Читаємо метадані…', 'Reading metadata…');
    $('summary').textContent = '';
    $('issues').replaceChildren();
    const video = await inspectVideo(file).catch(() => null);
    if (current === request) {
      const bitrate = video?.duration && file.size * 8 / video.duration / 1e6;
      fill({ ...video, bitrate }, file.name);
    }
  };
  $('fields').oninput = event => {
    if (event.target !== $('model')) {
      request++;
      $('source').textContent = '';
    }
    check();
  };
  function loadSettings() {
    if (!location.hash.startsWith('#params=')) return check();
    request++;
    const params = new URLSearchParams(location.hash.length <= 256 ? location.hash.slice(8) : '');
    const values = {};
    for (const key of ['width', 'height', 'fps', 'bitrate']) {
      const raw = params.get(key);
      if (!/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(raw)) continue;
      const value = Number(raw);
      const dimension = key === 'width' || key === 'height';
      if (dimension && (!Number.isInteger(value) || value > 65535)) continue;
      if (Number.isFinite(value) && value > 0) values[key] = value;
    }
    const codec = params.get('codec');
    if (['H.264', 'H.265', 'AV1'].includes(codec)) values.codec = codec;
    fill(values, t('Дані з інспектора метаданих', 'Settings from the metadata inspector'));
  }
  window.addEventListener('hashchange', loadSettings);
  loadSettings();
})();
