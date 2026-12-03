/* CodeProva hero: a live mainframe, built in code with three.js (MIT). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* ---------- core ---------- */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.body.classList.add('no-gl');
  throw e;
}
const phone = matchMedia('(max-width: 700px)').matches;
let dprCap = phone ? 1.75 : 2;
renderer.setPixelRatio(Math.min(devicePixelRatio, dprCap));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#000000');
scene.fog = new THREE.Fog('#000000', 60, 140);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

/* a small photo studio, baked into the environment */
(function studio() {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#020202');
  const panel = (w, h, i, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(22, 14, 3.2, [-22, 20, 20]);   // key softbox
  panel(2.4, 34, 7, [30, 4, 12]);      // strip, edge line
  panel(2.4, 34, 3.5, [-28, 2, -16]);  // back strip
  panel(40, 40, 0.35, [0, 34, 0]);     // soft top fill
  panel(60, 6, 0.12, [0, -20, -10]);   // floor bounce
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(s, 0.03).texture;
})();

/* brushed texture made in code, for anisotropic metal */
function brushed() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(255,128,255)'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    g.fillStyle = `rgba(255,${110 + Math.random() * 36 | 0},255,0.5)`;
    g.fillRect(0, y, 256, 1);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const BRUSH = brushed();
const mat = {
  satin: (c = '#a6a29c', r = 0.32) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: r, anisotropy: 0.7, anisotropyMap: BRUSH }),
  polish: (c = '#d8d6d2', r = 0.08) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: r }),
  dark: (c = '#2a2b2d', r = 0.38) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: r, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  glass: () => new THREE.MeshPhysicalMaterial({ color: '#cfd6de', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.16, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide }),
  glow: (c, i = 1.6) => new THREE.MeshStandardMaterial({ color: '#111', emissive: c, emissiveIntensity: i, roughness: 0.4, metalness: 0 })
};
const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
const RED = new THREE.Color('#ff6b5e'), GREEN = new THREE.Color('#7fd1a0'), WHITE = new THREE.Color('#ffffff');

/* ground: a dark reflective-looking floor that fades into the room */
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64),
  new THREE.MeshPhysicalMaterial({ color: '#0b0b0c', metalness: 0.6, roughness: 0.55 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);

/* post: bloom on glints only, ACES via OutputPass */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- input ---------- */
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

/* hold-to interaction with progress ring; first press also unlocks audio */
const holdBtn = document.getElementById('hold');
const ring = holdBtn ? holdBtn.querySelector('.ring circle') : null;
const hold = { down: false, v: 0 };
let actx = null;
function audio() {
  if (actx) return;
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
}
function tick(pitch = 1, gain = 0.18) {
  if (!actx || actx.state !== 'running') return;
  const n = actx.createBufferSource(), len = 0.05 * actx.sampleRate | 0;
  const b = actx.createBuffer(1, len, actx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
  n.buffer = b;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600 * pitch; f.Q.value = 6;
  const g = actx.createGain(); g.gain.value = gain;
  n.connect(f).connect(g).connect(actx.destination); n.start();
}
if (holdBtn) {
  const on = e => { e.preventDefault(); audio(); if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); hold.down = true; holdBtn.classList.add('on'); };
  const off = () => { hold.down = false; holdBtn.classList.remove('on'); };
  holdBtn.addEventListener('pointerdown', on);
  addEventListener('pointerup', off); addEventListener('pointercancel', off);
  holdBtn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) on(e); });
  holdBtn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') off(); });
}

/* ---------- labels projected from 3D ---------- */
const labelLayer = document.getElementById('labels');
const labels = [];
function label(text, sub, getPos, getAlpha, side = 'r') {
  const el = document.createElement('div');
  el.className = 'lab ' + side;
  el.innerHTML = '<i></i><b></b>' + (sub ? '<s></s>' : '');
  el.querySelector('b').textContent = text;
  if (sub) el.querySelector('s').textContent = sub;
  labelLayer.appendChild(el);
  const L = { el, getPos, getAlpha, v: new THREE.Vector3(), left: side.split(' ')[0] === 'l' };
  labels.push(L); return L;
}
function placeLabels() {
  for (const L of labels) {
    const a = L.getAlpha();
    if (a < 0.02) { L.el.style.opacity = 0; continue; }
    L.v.copy(L.getPos()).project(camera);
    let x = (L.v.x * 0.5 + 0.5) * innerWidth; const y = (-L.v.y * 0.5 + 0.5) * innerHeight;
    const w = L.w || (L.w = L.el.offsetWidth);   // keep labels on screen
    x = L.left ? Math.max(x, w + 8) : Math.min(x, innerWidth - w - 8);
    L.el.style.opacity = L.v.z < 1 ? a : 0;
    L.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${L.left ? '-100%' : '0'},-50%)`;
  }
}

/* ---------- scroll-directed camera ---------- */
const beats = [...document.querySelectorAll('.st-beat')];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
function scrollIndex() {
  // continuous beat index: which beat's centre is at the viewport centre
  const mid = innerHeight * 0.5;
  let idx = 0;
  for (let i = 0; i < beats.length; i++) {
    const r = beats[i].getBoundingClientRect();
    const c = r.top + r.height / 2;
    if (c <= mid) idx = i;
    if (c > mid && i > 0) {
      const p = beats[i - 1].getBoundingClientRect();
      const pc = p.top + p.height / 2;
      return i - 1 + ease((mid - pc) / (c - pc));
    }
  }
  return idx;
}
const S = {};            // current (smoothed) state
const T = {};            // target state from scroll
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
function targetFrom(cues, f) {
  const i = Math.min(Math.floor(f), cues.length - 1), j = Math.min(i + 1, cues.length - 1), k = f - i;
  const a = cues[i], b = cues[j];
  for (const key of Object.keys(a)) {
    if (Array.isArray(a[key])) T[key] = a[key].map((v, n) => v + (b[key][n] - v) * k);
    else T[key] = a[key] + ((b[key] ?? a[key]) - a[key]) * k;
  }
}
function damp(dt, speed = 3.2) {
  const k = reduce ? 1 : 1 - Math.exp(-dt * speed);
  for (const key of Object.keys(T)) {
    if (S[key] === undefined) { S[key] = Array.isArray(T[key]) ? T[key].slice() : T[key]; continue; }
    if (Array.isArray(T[key])) for (let n = 0; n < T[key].length; n++) S[key][n] += (T[key][n] - S[key][n]) * k;
    else S[key] += (T[key] - S[key]) * k;
  }
}
function aimCamera() {
  // frame by size: pull back on tall screens so the same cue works on a phone
  const aspect = innerWidth / innerHeight;
  const pull = aspect < 1 ? Math.min(1.9, 1.15 / aspect) : 1;
  tmpA.fromArray(S.look); tmpB.fromArray(S.cam).sub(tmpA).multiplyScalar(pull);
  // cursor parallax
  pointer.sx += (pointer.x - pointer.sx) * 0.05; pointer.sy += (pointer.y - pointer.sy) * 0.05;
  const right = new THREE.Vector3().crossVectors(tmpB, camera.up).normalize();
  const amt = reduce ? 0 : tmpB.length() * 0.025;
  camera.position.copy(tmpA).add(tmpB).addScaledVector(right, -pointer.sx * amt).add(new THREE.Vector3(0, pointer.sy * amt, 0));
  // on wide screens shift the subject right of the text column
  camera.lookAt(tmpA);
  const shift = aspect > 1.1 ? -(S.offX ?? 0.18) : 0;
  camera.setViewOffset(innerWidth, innerHeight, shift * innerWidth, aspect > 1.1 ? 0 : innerHeight * (S.offY ?? 0.12), innerWidth, innerHeight);
  scene.environmentRotation.set(pointer.sy * 0.45, -pointer.sx * 0.8, 0);
}

/* ---------- loop, adaptive quality ---------- */
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', () => { resize(); for (const L of labels) L.w = 0; });
let frames = 0, acc = 0, useBloom = true, clock = new THREE.Clock(), time = 0;
function adapt(dt) {
  frames++; acc += dt;
  if (acc < 2) return;
  const fps = frames / acc; frames = 0; acc = 0;
  if (fps < 40 && dprCap > 1) { dprCap = 1; renderer.setPixelRatio(1); resize(); }
  else if (fps < 40 && useBloom) useBloom = false;
}
function start(cues, update) {
  resize();
  targetFrom(cues, scrollIndex()); damp(1);
  renderer.compileAsync(scene, camera).catch(() => {}).finally(() => {
    document.body.classList.add('ready');
    const story = document.getElementById('story');
    let off = false;
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1);
      /* render only while the story is on screen */
      const nowOff = story.getBoundingClientRect().bottom < 0;
      if (nowOff !== off) { off = nowOff; document.body.classList.toggle('st-off', off); }
      if (off) return;
      targetFrom(cues, scrollIndex());
      const press = hold.down ? 1 : 0;
      hold.v += (press - hold.v) * (1 - Math.exp(-dt * (hold.down ? 1.6 : 3)));
      if (ring) ring.style.strokeDashoffset = (113 * (1 - hold.v)).toFixed(1);
      damp(dt);
      time += dt;
      update(S, time, dt);
      aimCamera();
      placeLabels();
      if (useBloom) composer.render(); else renderer.render(scene, camera);
      adapt(dt);
    });
  });
}
/* blueprint toggle: every mesh shows its edges instead of its surface */
const blueprintBtn = document.getElementById('blueprint');
const edgeSets = [];
function addEdges(mesh) {
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25),
    new THREE.LineBasicMaterial({ color: '#cfe3ff', transparent: true, opacity: 0.75 }));
  l.visible = false; mesh.add(l); edgeSets.push({ mesh, l });
}
let blueprint = false;
if (blueprintBtn) blueprintBtn.addEventListener('click', () => {
  blueprint = !blueprint;
  blueprintBtn.setAttribute('aria-pressed', blueprint);
  for (const { mesh, l } of edgeSets) { l.visible = blueprint; mesh.material.visible = !blueprint; }
});

/* ---------- Concept 2: the exploded mainframe ---------- */
const root = new THREE.Group(); scene.add(root);
const body = mat.dark('#3b3d42', .3), steel = mat.satin('#a9a59d', .3), chrome = mat.polish();
const parts = [];
function part(obj, pos, lift, order, edge = true) {
  obj.position.set(...pos); root.add(obj);
  const p = { obj, base: new THREE.Vector3(...pos), lift: new THREE.Vector3(...lift), order };
  parts.push(p);
  if (edge) obj.traverse(o => { if (o.isMesh && !o.userData.noEdge) addEdges(o); });
  return p;
}
const M = (geo, m) => new THREE.Mesh(geo, m);

/* shell */
part(M(rbox(4.7, .5, 4.7, .08), body), [0, .25, 0], [0, 0, 0], 0);
part(M(rbox(4.3, 8, .16, .05), body), [0, 4.5, -2.05], [0, 0, -4.6], .3);
part(M(rbox(.16, 8, 4.3, .05), body), [-2.15, 4.5, 0], [-3.8, 0, -1.6], .55);
const sideR = M(rbox(.16, 8, 4.3, .05), body);
for (let k = 0; k < 14; k++) { const v = M(rbox(.04, .08, 3.2, .015), chrome); v.position.set(.1, -3.2 + k * .5, 0); v.userData.noEdge = true; sideR.add(v); }
part(sideR, [2.15, 4.5, 0], [4.4, 0, -1.4], .5);
const top = new THREE.Group();
top.add(M(rbox(4.7, .6, 4.7, .1), body));
const okRing = M(new THREE.TorusGeometry(1.4, .05, 12, 120), mat.glow('#7fd1a0', 0)); okRing.rotation.x = Math.PI / 2; okRing.position.y = .32; okRing.userData.noEdge = true; top.add(okRing);
part(top, [0, 8.8, 0], [0, 5.2, 0], 1);

/* glass door with a polished frame */
const door = new THREE.Group();
const pane = M(new THREE.BoxGeometry(4.1, 7.8, .05), mat.glass()); pane.userData.noEdge = true; door.add(pane);
for (const [w, h, x, y] of [[4.3, .12, 0, 3.95], [4.3, .12, 0, -3.95], [.12, 8, -2.1, 0], [.12, 8, 2.1, 0]]) { const f = M(rbox(w, h, .12, .04), chrome); f.position.set(x, y, 0); door.add(f); }
const handle = M(rbox(.08, 1.4, .12, .03), chrome); handle.position.set(1.8, 0, .1); door.add(handle);
part(door, [0, 4.5, 2.18], [-6.4, 0, 2.6], .92);

/* status light panel behind the glass: the pulse */
const lightPanel = new THREE.Group();
lightPanel.add(M(rbox(3.8, 7.2, .08, .03), mat.dark('#121314', .5)));
const LN = 72, lights = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .07, .04), new THREE.MeshBasicMaterial({ toneMapped: false }), LN);
lights.userData.noEdge = true; lights.frustumCulled = false;
const lm = new THREE.Matrix4();
for (let i = 0; i < LN; i++) { lm.makeTranslation(-1.35 + (i % 4) * .9, -3.2 + Math.floor(i / 4) * .376, .06); lights.setMatrixAt(i, lm); lights.setColorAt(i, WHITE); }
lightPanel.add(lights);

part(lightPanel, [0, 4.5, 1.95], [6.8, 1.2, -1.2], .8);

/* the four layers CodeProva reads */
const LAYERS = [
  { name: 'Output files', sub: 'what the business sees', y: 1.6, lift: [0, -.5, 3.6], order: .2 },
  { name: 'Data records', sub: 'both systems, every record', y: 3.4, lift: [0, .5, 3.6], order: .4 },
  { name: 'COBOL programs', sub: 'the business rules', y: 5.2, lift: [0, 1.5, 3.6], order: .6 },
  { name: 'Copybooks', sub: 'the record layouts', y: 7.0, lift: [0, 2.5, 3.6], order: .75 }
];
const layerParts = LAYERS.map((L, n) => {
  const g = new THREE.Group();
  g.add(M(rbox(3.6, .5, 3.4, .07), steel));
  const strip = M(new THREE.BoxGeometry(2.4, .05, .02), mat.glow('#ffffff', 1.1)); strip.position.set(-.3, 0, 1.71); strip.userData.noEdge = true; g.add(strip);
  // a few details on top of each layer, so each reads as a different thing
  const det = n === 0 ? 18 : n === 1 ? 7 : n === 2 ? 5 : 9;
  for (let k = 0; k < det; k++) {
    let d;
    if (n === 1) { d = M(rbox(2.8, .05, 2.4, .02), k % 2 ? chrome : body); d.position.set(0, .28 + k * .07, -.1); }
    else if (n === 3) { const w = [.5, .9, .35, .7, 1.1, .4, .6, .8, .45][k]; d = M(rbox(w, .1, .5, .03), chrome); d.position.set(-1.3 + w / 2 + (k % 3) * 1.0, .3, -1.0 + Math.floor(k / 3) * .75); }
    else if (n === 0) { d = M(rbox(.32, .12, .32, .04), chrome); d.position.set(-1.2 + (k % 6) * .48, .31, -.8 + Math.floor(k / 6) * .62); }
    else { d = M(rbox(2.9 - k * .35, .04, .14, .02), chrome); d.position.set(-1.45 + (2.9 - k * .35) / 2, .27, -1.0 + k * .45); }
    d.userData.noEdge = true; g.add(d);
  }
  return part(g, [0, L.y, 0], L.lift, L.order);
});

/* the line of COBOL, drawn into a texture */
const cv = document.createElement('canvas'); cv.width = 1400; cv.height = 520;
const codeTex = new THREE.CanvasTexture(cv); codeTex.colorSpace = THREE.SRGBColorSpace; codeTex.anisotropy = 4;
function drawCode() {
  const g = cv.getContext('2d');
  g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, 1400, 520);
  g.strokeStyle = '#313131'; g.lineWidth = 4; g.strokeRect(2, 2, 1396, 516);
  g.font = '500 30px "Geist Mono", ui-monospace, monospace'; g.fillStyle = '#9b9b9b';
  g.fillText('CBACT04C  ·  interest calculation', 48, 70);
  const rows = [['436', '   INVALID KEY'], ['437', "     MOVE 'DEFAULT' TO FD-DIS-ACCT-GROUP-ID"], ['438', '     PERFORM 1200-A-GET-DEFAULT-INT-RATE']];
  rows.forEach(([n, t], i) => {
    const y = 190 + i * 100;
    if (n === '437') { g.fillStyle = 'rgba(255,107,94,0.18)'; g.fillRect(24, y - 62, 1352, 86); g.fillStyle = '#ff6b5e'; g.fillRect(24, y - 62, 8, 86); }
    g.font = '500 33px "Geist Mono", ui-monospace, monospace';
    g.fillStyle = n === '437' ? '#ff9b91' : '#6f6f6f'; g.fillText(n, 56, y);
    g.fillStyle = n === '437' ? '#ffffff' : '#a8a8a8'; g.fillText(t, 140, y);
  });
  codeTex.needsUpdate = true;
}
drawCode(); if (document.fonts) document.fonts.ready.then(drawCode);
const screen = M(new THREE.PlaneGeometry(4.2, 1.56), new THREE.MeshBasicMaterial({ map: codeTex, toneMapped: false, transparent: true }));
screen.userData.noEdge = true;
layerParts[2].obj.add(screen);

/* labels */
const lv = new THREE.Vector3();
const wp = o => o.getWorldPosition(lv);
LAYERS.forEach((L, n) => label(L.name, L.sub, () => wp(layerParts[n].obj).add(new THREE.Vector3(2.0, 0, 0)), () => ease((S.ex - .55) / .45) * (1 - S.c), 'r'));
label('Line 437', '448 accounts · −$41,304.58', () => wp(screen).add(new THREE.Vector3(-1.9, -1.05, 0)), () => S.c, 'r red');
label('Verified', 'signed off, with evidence', () => lv.set(1.5, 9.2, 1.2), () => S.ok, 'r green');
label('Status lights', 'it runs every night', () => lv.set(1.9, 6.2, 2.2), () => S.lt, 'r');

const cues = [
  { cam: [12.5, 9, 22], look: [0, 4.9, 0], offX: .25, offY: -.3, e: 0, c: 0, ok: 0, lt: 0 },
  { cam: [5, 7.2, 12.5], look: [0, 5.2, 1.6], offX: .2, offY: .12, e: 0, c: 0, ok: 0, lt: 1 },
  { cam: [13, 10, 27], look: [.6, 6.2, 1.2], offX: .2, offY: .12, e: 1, c: 0, ok: 0, lt: 0 },
  { cam: [1.8, 8.8, 15.5], look: [0, 8.1, 5.2], offX: .2, offY: .12, e: 1, c: 1, ok: 0, lt: 0 },
  { cam: [-11.5, 10, 22], look: [0, 5.2, 0], offX: .18, offY: .12, e: 0, c: 0, ok: 1, lt: 0 },
  { cam: [-13, 10.5, 26], look: [0, 5.2, 0], offX: .2, offY: .12, e: 0, c: 0, ok: 1, lt: 0 }
];

const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const lc = new THREE.Color();
let lastStep = 0;
function update(S, t, dt) {
  const e = Math.max(S.e, hold.v);
  S.ex = e;
  for (const p of parts) {
    const delay = (1 - p.order) * .42, u = ease((e - delay) / .58);
    p.obj.position.copy(p.base).addScaledVector(p.lift, u);
  }
  const step = Math.floor(e * 6);
  if (step !== lastStep && hold.v > .05) tick(1 + step * .08, .14);
  lastStep = step;
  /* code screen rises out of the COBOL layer and faces the camera */
  const c = S.c;
  screen.visible = c > .01;
  screen.scale.setScalar(Math.max(.001, c));
  screen.position.set(0, .3 + c * 1.45, 1.75 + c * .5);
  screen.rotation.x = -(1 - c) * Math.PI / 2;
  /* pulse: one clock drives the status lights */
  const beat = Math.floor(t * (reduce ? 0 : 2.5));
  for (let i = 0; i < LN; i++) {
    const on = hash(i, beat) > .45;
    lc.set(i % 7 === 3 ? '#7fd1a0' : '#ffffff').multiplyScalar(on ? 1.6 : .12);
    lights.setColorAt(i, lc);
  }
  lights.instanceColor.needsUpdate = true;
  okRing.material.emissiveIntensity = S.ok * 2.6;
}
start(cues, update);
