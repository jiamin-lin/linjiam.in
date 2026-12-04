'use strict';

const canvas = document.querySelector('.field');
const viewport = document.querySelector('.viewport');
const context = canvas.getContext('2d');

if (context) {
  const motionButton = document.querySelector('.motion');
  const motionLabel = document.querySelector('.motion-label');
  const controls = document.querySelector('.instrument-controls');
  const shapeButtons = Array.from(document.querySelectorAll('.shape-options button'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const turn = 2 * Math.PI;
  const rows = 132;
  const columns = 22;
  const count = rows * columns;
  const colorBands = ['#576bcb3f', '#667ee761', '#7792fd80', '#83a5ff9a', '#98b7ffb0', '#b0ceffcf', '#c5dfffec'];
  const points = new Float32Array(count * 3);
  const origin = new Float32Array(points.length);
  const projected = new Float32Array(points.length);
  const shapeFunctions = [orbit, pulse, crystal];
  const shapes = shapeFunctions.map(sample);
  const segments = [];
  const buckets = colorBands.map(() => []);
  const stars = Array.from({ length: 74 }, (_, index) => ({
    x: fraction(Math.sin((index + 1) * 127.1) * 43758.5453),
    y: fraction(Math.sin((index + 1) * 311.7) * 25931.428),
    glow: .16 + fraction(index * .618) * .64,
    size: index % 13 === 0 ? 1.65 : .7,
  }));
  const pointer = { x: 0, y: 0 };
  const tilt = { x: 0, y: 0 };
  let activeShape = 0;
  let morphStart = -Infinity;
  let paused = reducedMotion.matches;
  let frame = null;
  let lastFrameTime = null;
  let sceneTime = 0;
  let width = 0;
  let height = 0;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const point = row * columns + column;
      const nextRow = ((row + 1) % rows) * columns + column;
      const nextColumn = row * columns + (column + 1) % columns;
      segments.push([point * 3, nextRow * 3, 0]);
      if (row % 3 === 0) segments.push([point * 3, nextColumn * 3, 1]);
    }
  }

  function fraction(value) {
    return value - Math.floor(value);
  }

  function orbit(u, v) {
    const angle = 2 * u;
    const radius = .89 + .31 * Math.cos(3 * u);
    const tube = .275 + .025 * Math.sin(6 * u);
    const offset = tube * Math.cos(v);
    return [
      (radius + offset) * Math.cos(angle),
      (radius + offset) * Math.sin(angle),
      .44 * Math.sin(3 * u) + tube * Math.sin(v),
    ];
  }

  function pulse(u, v) {
    const latitude = Math.PI * Math.cos(v) * .5;
    const radius = 1.11 + .19 * Math.cos(6 * u + 3 * latitude) * Math.cos(latitude) ** 2;
    const span = radius * Math.cos(latitude);
    const angle = u + .1 * Math.sin(v);
    return [span * Math.cos(angle), radius * Math.sin(latitude), span * Math.sin(angle)];
  }

  function crystal(u, v) {
    const radiusAtFace = Math.cos(Math.PI / 6) / Math.cos((u % (turn / 6)) - Math.PI / 6);
    const altitude = Math.cos(v);
    const radius = (1 - .82 * Math.abs(altitude)) * radiusAtFace;
    const angle = u + altitude * .55 + .045 * Math.sin(v);
    return [1.15 * radius * Math.cos(angle), altitude * 1.43, 1.15 * radius * Math.sin(angle)];
  }

  function sample(shape) {
    const vertices = new Float32Array(count * 3);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const u = turn * row / rows;
        const v = turn * column / columns;
        vertices.set(shape(u, v), 3 * (row * columns + column));
      }
    }
    return vertices;
  }

  function selectShape(index) {
    if (index === activeShape) return;
    origin.set(points);
    activeShape = index;
    morphStart = paused ? -Infinity : sceneTime;
    shapeButtons.forEach((button, position) => {
      button.setAttribute('aria-pressed', String(position === index));
    });
    if (paused) render();
  }

  function drawStars() {
    context.fillStyle = '#b7ceff';
    for (const star of stars) {
      context.globalAlpha = star.glow * (.76 + .23 * Math.sin(sceneTime * .8 + star.x * 24));
      context.fillRect(star.x * width + tilt.x * 9, star.y * height + tilt.y * 9, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function render() {
    if (!width || !height) return;
    const progress = Math.min(1, (sceneTime - morphStart) / .85);
    const ease = progress * progress * (3 - 2 * progress);
    const shape = shapes[activeShape];
    const scale = Math.min(width * .29, height * .32);
    const yaw = .32 * Math.sin(sceneTime * .52) + tilt.x * .5;
    const pitch = -.24 + .16 * Math.sin(sceneTime * .38) - tilt.y * .48;
    const roll = -.36 + sceneTime * .2;
    const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
    const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);
    const sinRoll = Math.sin(roll), cosRoll = Math.cos(roll);

    for (let i = 0; i < points.length; i += 3) {
      points[i] = origin[i] + (shape[i] - origin[i]) * ease;
      points[i + 1] = origin[i + 1] + (shape[i + 1] - origin[i + 1]) * ease;
      points[i + 2] = origin[i + 2] + (shape[i + 2] - origin[i + 2]) * ease;
      const x = points[i] * cosYaw + points[i + 2] * sinYaw;
      const zBeforePitch = points[i + 2] * cosYaw - points[i] * sinYaw;
      const y = points[i + 1] * cosPitch - zBeforePitch * sinPitch;
      const z = points[i + 1] * sinPitch + zBeforePitch * cosPitch;
      const perspective = 4 / (4 - z);
      projected[i] = width * .5 + scale * perspective * (x * cosRoll - y * sinRoll);
      projected[i + 1] = height * .5 + scale * perspective * (x * sinRoll + y * cosRoll);
      projected[i + 2] = z;
    }

    for (const bucket of buckets) bucket.length = 0;
    for (const segment of segments) {
      const [from, to, across] = segment;
      const depth = (projected[from + 2] + projected[to + 2]) * .5;
      const band = Math.max(0, Math.min(buckets.length - 1, Math.floor((depth + 1.2) * 3) - across));
      buckets[band].push(segment);
    }

    context.clearRect(0, 0, width, height);
    drawStars();
    buckets.forEach((bucket, index) => {
      context.strokeStyle = colorBands[index];
      context.lineWidth = .52 + index * .07;
      context.beginPath();
      for (const [from, to] of bucket) {
        context.moveTo(projected[from], projected[from + 1]);
        context.lineTo(projected[to], projected[to + 1]);
      }
      context.stroke();
    });

    context.fillStyle = '#d8e8ff';
    for (let index = 0; index < count; index += 37) {
      const i = index * 3;
      const intensity = .16 + .84 * Math.max(0, Math.sin(index * .43 - sceneTime * 1.7)) ** 7;
      context.globalAlpha = intensity * Math.max(.2, .7 + projected[i + 2] * .32);
      context.fillRect(projected[i], projected[i + 1], 1.45, 1.45);
    }
    context.globalAlpha = 1;
  }

  function animate(time) {
    frame = null;
    if (paused || document.hidden) return;
    const delta = lastFrameTime === null ? 0 : time - lastFrameTime;
    if (lastFrameTime === null || delta >= 1000 / 35) {
      sceneTime += Math.min(delta, 50) / 1000;
      const response = 1 - Math.exp(-Math.min(delta, 50) / 160);
      tilt.x += (pointer.x - tilt.x) * response;
      tilt.y += (pointer.y - tilt.y) * response;
      lastFrameTime = time;
      render();
    }
    frame = requestAnimationFrame(animate);
  }

  function updateLoop() {
    if (!paused && !document.hidden) {
      if (frame === null) frame = requestAnimationFrame(animate);
    } else {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      lastFrameTime = null;
    }
  }

  function setPaused(next) {
    paused = next;
    motionButton.dataset.paused = String(paused);
    motionLabel.textContent = paused ? '播放动画' : '暂停动画';
    updateLoop();
  }

  function resize() {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    const density = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    render();
  }

  shapeButtons.forEach((button, index) => button.addEventListener('click', () => selectShape(index)));
  viewport.addEventListener('click', () => selectShape((activeShape + 1) % shapes.length));
  viewport.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const bounds = viewport.getBoundingClientRect();
    pointer.x = 2 * (event.clientX - bounds.left) / width - 1;
    pointer.y = 2 * (event.clientY - bounds.top) / height - 1;
  });
  viewport.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  motionButton.addEventListener('click', () => setPaused(!paused));
  reducedMotion.addEventListener('change', (event) => setPaused(event.matches));
  document.addEventListener('visibilitychange', updateLoop);
  new ResizeObserver(resize).observe(viewport);

  viewport.dataset.ready = '';
  controls.hidden = false;
  motionButton.hidden = false;
  resize();
  setPaused(paused);
}
