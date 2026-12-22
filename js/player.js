/* BMWave player. The music is made live with the Web Audio API, so there are no audio files.
   The speed slider picks the playlist and the tempo. */
(function () {
  'use strict';

  const PLAYLISTS = [
    { to: 50, name: 'Night Cruise', text: 'Smooth tunes for evening drives.', bass: [45, 45, 41, 43], chord: [0, 3, 7, 10], wave: 'sine', hats: 2, cut: 700 },
    { to: 75, name: 'Classic Drive', text: 'Old-school vibes for vintage fans.', bass: [48, 45, 41, 43], chord: [0, 4, 7, 9], wave: 'triangle', hats: 2, cut: 1400 },
    { to: 105, name: 'i-Electric Flow', text: 'Futuristic synth sounds.', bass: [40, 40, 47, 43], chord: [0, 7, 12, 15], wave: 'sawtooth', hats: 4, cut: 1500 },
    { to: 999, name: 'M-Series Beats', text: 'Powerful tracks full of adrenaline.', bass: [38, 38, 41, 36], chord: [0, 3, 7, 12], wave: 'square', hats: 4, cut: 2200 }
  ];
  const hz = (note) => 440 * Math.pow(2, (note - 69) / 12);

  let audio = null;     // { ctx, out, analyser, noise }
  let playing = false;
  let timer = 0;
  let step = 0;
  let nextTime = 0;
  let speed = 90;

  const current = () => PLAYLISTS.find((p) => speed <= p.to);
  const bpm = () => Math.round(70 + (speed - 30) * 0.8);

  function setup() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();
    const out = ctx.createGain();
    out.gain.value = 0.5;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    out.connect(analyser);
    analyser.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return { ctx, out, analyser, noise };
  }

  function tone(type, from, to, time, length, volume, cut) {
    const { ctx, out } = audio;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, time + length);
    filter.frequency.value = cut;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(time);
    osc.stop(time + length + 0.05);
  }

  function hat(time) {
    const { ctx, out, noise } = audio;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    src.connect(filter).connect(gain).connect(out);
    src.start(time);
  }

  // One step is a sixteenth note. The bass note changes every bar.
  function playStep(time) {
    const p = current();
    const sixteenth = 15 / bpm();
    const root = p.bass[Math.floor(step / 16) % p.bass.length];
    if (step % 4 === 0) tone('sine', 140, 45, time, 0.22, 0.9, 900);
    if (step % 4 === 2 || (p.hats === 4 && step % 2 === 1)) hat(time);
    if (step % 4 !== 0 && step % 2 === 0) tone(p.wave, hz(root), hz(root), time, sixteenth * 1.8, 0.26, p.cut / 2);
    const note = p.chord[[0, 2, 1, 3, 2, 1, 3, 0][(step >> 1) % 8]];
    if (step % 2 === 0) tone(p.wave, hz(root + 24 + note), hz(root + 24 + note), time, sixteenth * 3, 0.09, p.cut);
    step = (step + 1) % 64;
  }

  function schedule() {
    while (nextTime < audio.ctx.currentTime + 0.15) {
      playStep(nextTime);
      nextTime += 15 / bpm();
    }
  }

  function initPlayer() {
    const slider = document.getElementById('speed');
    const canvas = document.querySelector('[data-wave]');
    if (!slider || !canvas) return;
    const $ = (name) => document.querySelector('[data-' + name + ']');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const pen = canvas.getContext('2d');
    const samples = new Uint8Array(1024);
    let phase = 0;
    let last = 0;

    function drawText() {
      speed = Number(slider.value);
      const p = current();
      $('speed').textContent = speed + ' km/h';
      slider.setAttribute('aria-valuetext', speed + ' kilometres per hour, ' + p.name);
      slider.style.setProperty('--fill', (speed - 30) + '%');
      $('name').textContent = p.name;
      $('text').textContent = p.text;
      $('bpm').textContent = bpm();
      $('disc').style.animationDuration = 240 / bpm() + 's';
    }

    function drawWave(now) {
      if (!canvas.isConnected) return;
      const dt = Math.min(50, now - last);
      last = now;
      const ratio = Math.min(2, devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.clearRect(0, 0, w, h);
      phase += dt * speed / 60000;
      if (playing) audio.analyser.getByteTimeDomainData(samples);
      for (let band = 0; band < 4; band++) {
        pen.beginPath();
        const base = h * (0.52 + band * 0.13);
        for (let x = 0; x <= w + 8; x += 8) {
          const swell = Math.sin(x / (w * 0.16 + 60) + phase * (1.2 + band * 0.4) + band) * h * (0.05 + speed / 1800);
          const sound = playing ? (samples[Math.floor(x / (w + 8) * 1000)] - 128) / 128 * h * (0.32 - band * 0.05) : 0;
          pen.lineTo(x, base + swell + sound);
        }
        pen.lineTo(w, h);
        pen.lineTo(0, h);
        pen.fillStyle = ['#1f63d6', '#3b7bea', '#5b8ef3', '#8fb3f8'][band];
        pen.fill();
      }
      if (!calm.matches) requestAnimationFrame(drawWave);
    }

    function stop() {
      playing = false;
      clearInterval(timer);
      if (audio) audio.ctx.suspend();
      showState();
    }
    function showState() {
      $('play').setAttribute('aria-pressed', String(playing));
      $('play-text').textContent = playing ? 'Pause' : 'Play';
      $('disc').classList.toggle('spin', playing);
    }
    async function toggle() {
      if (playing) { stop(); return; }
      audio = audio || setup();
      if (!audio) { $('text').textContent = 'This browser cannot play sound.'; return; }
      await audio.ctx.resume();
      playing = true;
      step = 0;
      nextTime = audio.ctx.currentTime + 0.05;
      clearInterval(timer);
      timer = setInterval(() => (canvas.isConnected ? schedule() : stop()), 40);
      showState();
    }

    slider.addEventListener('input', () => {
      drawText();
      if (calm.matches) drawWave(last + 16);
    });
    $('play').addEventListener('click', toggle);
    document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
    addEventListener('resize', () => { if (calm.matches) drawWave(last + 16); });
    drawText();
    requestAnimationFrame(drawWave);
  }

  const before = window.initPage;
  window.initPage = () => { before(); initPlayer(); };
  initPlayer();
})();
