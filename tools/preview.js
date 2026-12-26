(() => {
  'use strict';
  const t = toolText;
  const get = id => document.getElementById('pano-' + id);
  const video = get('video');
  const view = get('view');
  const canvas = view.querySelector('canvas');
  const status = get('status');
  const seek = get('seek');
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  let gl, program, texture, camera, url, drag, timer;
  let yaw = 0, pitch = 0, fov = 75;

  // Cast one perspective ray per pixel, then map longitude and latitude to the video.
  function setup() {
    gl = canvas.getContext('webgl2', { alpha:false, antialias:false });
    if (!gl || gl.isContextLost()) throw Error();
    program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `#version 300 es
      out vec2 screen;
      void main() {
        screen = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(screen, 0., 1.);
      }`);
    attach(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec2 screen;
      uniform vec4 camera;
      uniform sampler2D frame;
      out vec4 color;
      void main() {
        vec3 ray = normalize(vec3(screen * camera.zw, 1.));
        float s = sin(camera.y), c = cos(camera.y);
        ray.yz = mat2(c,-s,s,c) * ray.yz;
        float lon = atan(ray.x, ray.z) + camera.x;
        float lat = asin(clamp(ray.y, -1., 1.));
        color = texture(frame, vec2(.5 + lon / 6.2831853, .5 - lat / 3.14159265));
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error();
    gl.useProgram(program);
    camera = gl.getUniformLocation(program, 'camera');
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function draw() {
    if (!texture || view.hidden) return;
    const scale = Math.tan(fov * Math.PI / 360);
    gl.uniform4f(camera, yaw, pitch, scale * canvas.width / canvas.height, scale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function resize() {
    if (view.hidden) return;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);

  function stopLoop() {
    if (timer === undefined) return;
    if ('cancelVideoFrameCallback' in video) video.cancelVideoFrameCallback(timer);
    else cancelAnimationFrame(timer);
    timer = undefined;
  }

  function close(message = '') {
    stopLoop();
    video.onloadeddata = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    if (texture) gl.deleteTexture(texture);
    if (program) gl.deleteProgram(program);
    texture = program = url = drag = null;
    view.hidden = true;
    status.textContent = message;
  }

  const unsupported = t('Браузер не зміг відкрити відео. Спробуйте MP4 з H.264 нижчої роздільної здатності.', 'Cannot open this video. Try a lower-resolution H.264 MP4.');
  function upload() {
    if (!texture || video.readyState < 2) return;
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      if (gl.getError() !== gl.NO_ERROR) throw Error();
      draw();
    } catch {
      close(unsupported);
    }
  }
  function loop() {
    if (video.paused || !url) return;
    upload();
    if (url) timer = video.requestVideoFrameCallback?.(loop) ?? requestAnimationFrame(loop);
  }

  const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function sync() {
    if (!Number.isFinite(video.duration)) return;
    seek.max = video.duration;
    seek.value = video.currentTime;
    get('time').textContent = clock(video.currentTime) + ' / ' + clock(video.duration);
  }
  function reset() {
    yaw = pitch = 0;
    fov = 75;
    draw();
  }
  function sound(muted) {
    video.muted = muted;
    get('audio').textContent = muted ? t('Увімкнути звук', 'Unmute') : t('Вимкнути звук', 'Mute');
  }
  const playLabel = t('Відтворити', 'Play');
  get('choose').onclick = () => get('file').click();
  get('file').onchange = event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    close();
    try { setup(); } catch {
      close(t('Для перегляду потрібен WebGL 2.', 'WebGL 2 is required for preview.'));
      return;
    }
    status.textContent = t('Відкриваємо відео…', 'Opening video…');
    get('play').textContent = playLabel;
    sound(true);
    reset();
    url = URL.createObjectURL(file);
    video.onloadeddata = () => {
      if (!url || video.currentSrc !== url) return;
      if (!Number.isFinite(video.duration) || !video.videoWidth ||
          Math.max(video.videoWidth, video.videoHeight) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) {
        close(unsupported);
        return;
      }
      status.textContent = file.name;
      view.hidden = false;
      sync();
      resize();
      upload();
      if (url) canvas.focus();
    };
    video.src = url;
  };
  video.onerror = () => { if (url) close(unsupported); };
  video.onplaying = () => {
    get('play').textContent = t('Пауза', 'Pause');
    stopLoop();
    loop();
  };
  video.onpause = () => { stopLoop(); get('play').textContent = playLabel; };
  video.onseeked = upload;
  video.ontimeupdate = sync;
  seek.oninput = () => { video.currentTime = seek.valueAsNumber; };
  get('audio').onclick = () => sound(!video.muted);
  get('close').onclick = () => { close(); get('choose').focus(); };
  get('play').onclick = () => {
    if (!video.paused) return video.pause();
    const current = url;
    video.play().catch(e => {
      if (current === url && e.name !== 'AbortError') close(unsupported);
    });
  };
  get('reset').onclick = reset;
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    close(t('Відкрийте відео повторно після відновлення WebGL.', 'Reopen the video after WebGL recovers.'));
  });
  window.addEventListener('pagehide', () => { if (url) close(); });

  function move(dx, dy, zoom = 0) {
    yaw = (yaw + dx) % (Math.PI * 2);
    pitch = clamp(pitch + dy, -Math.PI / 2, Math.PI / 2);
    fov = clamp(fov + zoom, 30, 110);
    draw();
  }
  get('in').onclick = () => move(0, 0, -10);
  get('out').onclick = () => move(0, 0, 10);
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onpointermove = e => {
    if (drag?.pointerId !== e.pointerId) return;
    const speed = fov * Math.PI / (180 * canvas.clientHeight);
    move((drag.clientX - e.clientX) * speed, (e.clientY - drag.clientY) * speed);
    drag = e;
  };
  canvas.onkeydown = e => {
    const commands = {
      ArrowLeft:[-.1, 0], ArrowRight:[.1, 0], ArrowUp:[0, .1], ArrowDown:[0, -.1],
      '+':[0, 0, -10], '=':[0, 0, -10], '-':[0, 0, 10]
    };
    if (e.ctrlKey || e.metaKey || !Object.hasOwn(commands, e.key)) return;
    e.preventDefault();
    move(...commands[e.key]);
  };
})();
