// 한옥거리 월드. 모든 물체는 상자(box)로 만들고, 재질별로 하나의 메시로 합칩니다.
import * as THREE from '../../vendor/three.min.js';

/* ---------- 난수: 새로고침해도 같은 마을이 나오도록 고정 ---------- */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 텍스처 ---------- */
export function texture(w, h, paint, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  paint(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
export function speckle(g, w, h, colors, seed, cell = 1) {
  const r = rng(seed);
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.fillRect(x, y, cell, cell);
  }
}
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

function makeTextures() {
  const S = 16, T = {};
  const plain = (colors, seed, cell) => texture(S, S, g => speckle(g, S, S, colors, seed, cell));
  T.snow = plain(['#f3f7fb', '#edf3f9', '#f7fafc', '#e6eef6'], 1, 2);
  T.plaster = plain(['#efe7d6', '#ebe2cf', '#f2ebdc'], 2, 2);
  T.leaf = plain(['#2c4f3c', '#35604a', '#264535', '#3d6c52'], 3, 2);
  T.gold = plain(['#e9ae3f', '#f2bd52', '#d99a30'], 4, 2);
  T.persimmon = plain(['#e8752a', '#f08a38', '#d9641f'], 5, 2);
  T.path = texture(32, 32, g => {
    speckle(g, 32, 32, ['#a79f94', '#b1a99d', '#9d958b'], 6, 2);
    const stones = [[0, 0, 14, 10], [15, 0, 17, 10], [0, 11, 9, 10], [10, 11, 12, 10], [23, 11, 9, 10], [0, 22, 17, 10], [18, 22, 14, 10]];
    const r = rng(60);
    for (const [x, y, w, h] of stones) {
      const v = 160 + Math.floor(r() * 32);
      g.fillStyle = `rgba(${v},${v - 6},${v - 16},.55)`; g.fillRect(x, y, w, h);
      rect(g, '#7f786f', x + w, y, 1, h + 1); rect(g, '#7f786f', x, y + h, w + 1, 1);
      rect(g, '#c6bfb4', x, y, w, 1);
    }
  });
  T.stone = texture(32, 32, g => {
    speckle(g, 32, 32, ['#8f8a84', '#99948d', '#a29d95'], 7, 2);
    for (const y of [0, 16]) { rect(g, '#6f6a65', 0, y + 15, 32, 1); rect(g, '#b6b1a9', 0, y, 32, 1); rect(g, '#6f6a65', y ? 9 : 22, y, 1, 16); }
  });
  T.rubble = texture(32, 32, g => {
    speckle(g, 32, 32, ['#b89b78', '#c0a481', '#ad906d'], 8, 2);
    const r = rng(80), cols = ['#77736e', '#8b8680', '#9c968e', '#6b6764', '#a39a8b'];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
      const x = i * 8 + (row % 2) * 4, w = 5 + Math.floor(r() * 2), h = 5 + Math.floor(r() * 2), c = cols[Math.floor(r() * 5)];
      for (const ox of [0, -32]) { rect(g, c, x + ox + 1, row * 8 + 1, w, h); rect(g, 'rgba(255,255,255,.22)', x + ox + 1, row * 8 + 1, w, 1); rect(g, 'rgba(0,0,0,.25)', x + ox + 1, row * 8 + h, w, 1); }
    }
  });
  const grain = (base, dark, light, seed) => texture(S, S, g => {
    rect(g, base, 0, 0, S, S); const r = rng(seed);
    for (let x = 0; x < S; x++) { const k = r(); g.fillStyle = k < .35 ? dark : k > .75 ? light : base; g.fillRect(x, 0, 1, S); if (r() < .4) rect(g, dark, x, Math.floor(r() * S), 1, 3); }
  });
  T.wood = grain('#5c3a28', '#4b2e1f', '#6b4632', 9);
  T.pillar = grain('#8a3a2b', '#74301f', '#9a4736', 10);
  T.trunk = grain('#6a4a37', '#553a2b', '#7b5843', 11);
  T.plank = texture(S, S, g => {
    speckle(g, S, S, ['#b9854b', '#c08c51', '#b07c43'], 12, 1);
    for (let y = 3; y < S; y += 4) rect(g, '#7f5529', 0, y, S, 1);
    rect(g, '#7f5529', 5, 0, 1, 3); rect(g, '#7f5529', 11, 4, 1, 3); rect(g, '#7f5529', 3, 8, 1, 3); rect(g, '#7f5529', 13, 12, 1, 3);
  });
  // 기와: u 방향으로 수키와와 암키와가 번갈아 나옵니다
  T.tile = texture(16, 16, g => {
    const band = ['#30363b', '#4d555b', '#677078', '#596269', '#3d444a', '#2a2f33', '#343a3f', '#2e3438'];
    for (let x = 0; x < 16; x++) rect(g, band[x % 8], x, 0, 1, 16);
    for (let x = 0; x < 16; x += 8) { rect(g, '#23282c', x + 1, 15, 4, 1); rect(g, '#262b2f', x + 5, 7, 3, 1); }
  });
  T.lattice = texture(32, 32, g => {
    speckle(g, 32, 32, ['#f6ead0', '#f3e5c6', '#f9efd9'], 13, 2);
    for (let i = 0; i < 32; i += 6) { rect(g, '#6b432c', i, 0, 1, 32); if (i > 6 && i < 24) rect(g, '#6b432c', 0, i, 32, 1); }
    rect(g, '#5c3a28', 0, 0, 32, 2); rect(g, '#5c3a28', 0, 30, 32, 2); rect(g, '#5c3a28', 0, 0, 2, 32); rect(g, '#5c3a28', 30, 0, 2, 32);
    rect(g, '#5c3a28', 15, 0, 2, 32); rect(g, '#7a5038', 2, 24, 28, 6);
  }, true);
  T.dancheong = texture(32, 16, g => {
    rect(g, '#2f7567', 0, 0, 32, 16); rect(g, '#1f554b', 0, 0, 32, 2); rect(g, '#1f554b', 0, 14, 32, 2);
    for (const x of [0, 16]) {
      rect(g, '#f0e6cf', x + 5, 4, 6, 8); rect(g, '#c63f33', x + 6, 4, 4, 8); rect(g, '#c63f33', x + 5, 6, 6, 4);
      rect(g, '#f0b94a', x + 7, 6, 2, 4); rect(g, '#3b6fb0', x + 1, 6, 2, 4); rect(g, '#3b6fb0', x + 13, 6, 2, 4);
    }
  });
  T.onggi = texture(S, S, g => { speckle(g, S, S, ['#5a3122', '#643828', '#50291c'], 14, 2); rect(g, '#8b5a43', 3, 2, 2, 9); rect(g, '#3f2016', 0, 13, 16, 1); });
  return T;
}

/* ---------- 거리의 굽은 중심선 ---------- */
export const LAYOUT = { gate: -56, chest: -69, stop: -62.6 };
export function centerX(z) {
  const t = Math.min(1, Math.max(0, (-z - 2) / 50));
  return 3.4 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);
}

/* ---------- 상자 모음 ---------- */
class Bricks {
  constructor() { this.sets = new Map(); }
  // uAxis: 윗면 텍스처의 u 방향('x' 또는 'z')
  box(mat, x0, y0, z0, x1, y1, z1, { uAxis = 'x', scale = 1, fit = false, tint = 1 } = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    let s = this.sets.get(mat);
    if (!s) this.sets.set(mat, s = { p: [], n: [], u: [], c: [], i: [] });
    const face = (pts, n, uv, shade) => {
      const b = s.p.length / 3;
      pts.forEach((p, k) => { s.p.push(...p); s.n.push(...n); s.u.push(uv[k][0], uv[k][1]); const v = shade * tint; s.c.push(v, v, v); });
      s.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const q = (a0, a1, b0, b1) => fit ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[a0 * scale, b0 * scale], [a1 * scale, b0 * scale], [a1 * scale, b1 * scale], [a0 * scale, b1 * scale]];
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], q(x0, x1, y0, y1), .93);
    face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], q(-x1, -x0, y0, y1), .9);
    face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], q(-z1, -z0, y0, y1), .84);
    face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], q(z0, z1, y0, y1), .84);
    const top = uAxis === 'x' ? q(x0, x1, -z1, -z0) : [[-z1, x0], [-z1, x1], [-z0, x1], [-z0, x0]].map(([a, b]) => [a * scale, b * scale]);
    face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], top, 1);
    if (y0 > .01) face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], q(x0, x1, z0, z1), .62);
  }
  meshes(materials, shadows) {
    const out = [];
    for (const [name, s] of this.sets) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3));
      g.setIndex(s.i);
      const m = new THREE.Mesh(g, materials[name]);
      m.castShadow = shadows && !['snow', 'path'].includes(name);
      m.receiveShadow = shadows;
      out.push(m);
    }
    return out;
  }
}

/* ---------- 한옥 ----------
   to(d, l): 건물 기준 좌표(깊이 d, 길이 l)를 월드 x, z로 바꿉니다. */
function hanok(B, r, to, len, depth, { uAxis, h = 3.7, fancy = false, layers = 6 }) {
  const bx = (m, d0, y0, l0, d1, y1, l1, o = {}) => { const [x0, z0] = to(d0, l0), [x1, z1] = to(d1, l1); B.box(m, x0, y0, z0, x1, y1, z1, { uAxis, ...o }); };
  const base = .6;
  bx('stone', -.3, 0, -.3, depth + .3, base, len + .3, { scale: .5 });
  bx('stone', -.9, 0, len / 2 - 1, -.3, base * .5, len / 2 + 1, { scale: .5 });
  bx('plaster', .7, base, .3, depth - .5, h, len - .3);
  bx('wood', .5, base, .1, .8, base + .3, len - .1);
  bx(fancy ? 'dancheong' : 'wood', .4, h - .45, 0, .85, h, len, fancy ? { scale: 1 } : {});
  const bays = Math.max(2, Math.round(len / 2.6)), bay = (len - .4) / bays;
  for (let i = 0; i <= bays; i++) bx(fancy ? 'pillar' : 'wood', .25, base, i * bay, .7, h, i * bay + .4);
  for (let i = 0; i < bays; i++) {
    const a = i * bay + .55, b = (i + 1) * bay - .15, mid = i === Math.floor(bays / 2) || r() < .6;
    if (mid) bx('lattice', .58, base + .3, a, .74, h - .55, b, { fit: true });
    else { bx('wood', .62, base + 1.2, a + .3, .73, base + 1.32, b - .3); bx('lattice', .6, base + 1.32, a + .35, .74, h - .8, b - .35, { fit: true }); }
  }
  // 서까래 끝
  for (let l = -.7; l < len + .6; l += .62) bx('rafter', -.75, h - .02, l, .5, h + .2, l + .24);
  // 지붕: 위로 갈수록 가팔라지는 곡선
  const half = depth / 2 + 1.25, mid = depth / 2;
  let y = h + .18;
  for (let i = 0; i < layers; i++) {
    const w = half * (1 - i / layers), next = half * (1 - (i + 1) / layers), th = .26 + i * .075, over = 1.15 - i * .05;
    bx('tile', mid - w, y, -over, mid + w, y + th, len + over);
    // 처마 끝을 살짝 들어 올림
    if (i < 2) for (const e of [-over, len + over - .8]) bx('tile', mid - w - .02, y + th - .04, e, mid + w + .02, y + th + .16 - i * .06, e + .8);
    // 지붕에 쌓인 눈
    for (const s of [-1, 1]) {
      let l = -over + .1;
      while (l < len + over - .4) {
        const seg = .8 + r() * 2.6, e = Math.min(len + over - .1, l + seg);
        if (r() < .8) { const full = r() < .5; bx('snow', mid + s * (next + .02), y + th, l, mid + s * (full ? w + .05 : next + (w - next) * (.5 + r() * .35)), y + th + .13, e); if (full) bx('snow', mid + s * (w + .005), y + th - .1, l + .15, mid + s * (w + .05), y + th, e - .2); }
        l = e + r() * .5;
      }
    }
    y += th;
  }
  bx('tile', mid - .34, y - .05, -1, mid + .34, y + .34, len + 1);
  bx('plaster', mid - .36, y + .08, -.9, mid + .36, y + .17, len + .9);
  bx('snow', mid - .3, y + .34, -.8, mid + .3, y + .45, len + .8);
  for (const e of [-1.15, len + .65]) bx('tile', mid - .38, y - .05, e, mid + .38, y + .72, e + .5);
}

function wall(B, x0, z0, x1, z1, uAxis) {
  const t = .4;
  const ax = Math.min(x0, x1) - (uAxis === 'z' ? t : 0), bx = Math.max(x0, x1) + (uAxis === 'z' ? t : 0);
  const az = Math.min(z0, z1) - (uAxis === 'x' ? t : 0), bz = Math.max(z0, z1) + (uAxis === 'x' ? t : 0);
  B.box('rubble', ax, 0, az, bx, 1.7, bz, { scale: .5 });
  const o = .28, k = uAxis === 'z' ? [o, 0] : [0, o];
  B.box('tile', ax - k[0], 1.7, az - k[1], bx + k[0], 1.92, bz + k[1], { uAxis });
  B.box('tile', ax, 1.92, az, bx, 2.12, bz, { uAxis });
  B.box('snow', ax + .08, 2.12, az + .08, bx - .08, 2.24, bz - .08);
}

function pine(B, r, x, z, h) {
  B.box('trunk', x - .3, 0, z - .3, x + .3, h * .55, z + .3);
  let y = h * .35;
  for (let i = 0; i < 4; i++) {
    const w = 1.9 - i * .42, t = .8;
    B.box('leaf', x - w, y, z - w, x + w, y + t, z + w);
    B.box('snow', x - w + .1, y + t, z - w + .1, x + w - .1, y + t + .12, z + w - .1);
    y += t + .25;
  }
}
function persimmonTree(B, r, x, z) {
  B.box('trunk', x - .22, 0, z - .22, x + .22, 3.4, z + .22);
  const arms = [[1.6, .3], [-1.5, .5], [.3, 1.5], [-.2, -1.6], [1, -1], [-1, 1]];
  arms.forEach(([dx, dz], i) => {
    const y = 2.3 + i * .32;
    B.box('trunk', x, y, z, x + dx, y + .16, z + (Math.abs(dz) < .4 ? .16 : dz * .2));
    B.box('trunk', x + dx - .08, y, z, x + dx + .08, y + .16, z + dz);
    B.box('snow', x + dx - .1, y + .16, z, x + dx + .1, y + .22, z + dz);
    for (let k = 0; k < 2; k++) { const px = x + dx * (.55 + k * .45), pz = z + dz * (.4 + k * .6); B.box('persimmon', px - .13, y - .28, pz - .13, px + .13, y - .02, pz + .13, { fit: true }); }
  });
}
function lantern(B, x, z, side) {
  // 청사초롱: 위는 붉은색, 아래는 푸른색
  B.box('wood', x - .1, 0, z - .1, x + .1, 3.05, z + .1);
  B.box('wood', x - .1, 2.85, z - .07, x - side * 1, 3, z + .07);
  const lx = x - side * .8;
  B.box('gold', lx - .3, 2.66, z - .3, lx + .3, 2.74, z + .3);
  B.box('glowRed', lx - .27, 2.24, z - .27, lx + .27, 2.66, z + .27, { fit: true });
  B.box('glowBlue', lx - .27, 1.92, z - .27, lx + .27, 2.24, z + .27, { fit: true });
  B.box('gold', lx - .3, 1.85, z - .3, lx + .3, 1.92, z + .3);
  B.box('glowRed', lx - .04, 1.5, z - .04, lx + .04, 1.85, z + .04);
}
const JARS = [[0, 0, 1], [.95, .2, .75], [.3, .95, .62]];             // 독 세 개의 자리와 크기
function jar(B, x, z, s) {
  const w = .42 * s;
  B.box('onggi', x - w * .8, 0, z - w * .8, x + w * .8, .2 * s, z + w * .8);
  B.box('onggi', x - w, .2 * s, z - w, x + w, .95 * s, z + w, { fit: true });
  B.box('onggi', x - w * .75, .95 * s, z - w * .75, x + w * .75, 1.1 * s, z + w * .75);
  B.box('snow', x - w * .7, 1.1 * s, z - w * .7, x + w * .7, 1.1 * s + .09, z + w * .7);
}
function jars(B, x, z) { for (const [dx, dz, s] of JARS) jar(B, x + dx, z + dz, s); }

/* ---------- 마당에서 누르면 움직이는 것: 장독대와 왼쪽 등 ---------- */
function makeToys(scene, M, shadows) {
  const pots = new THREE.Group(), lamp = new THREE.Group(); scene.add(pots, lamp);
  const list = JARS.map(([dx, dz, s]) => {
    const g = new THREE.Group(), b = new Bricks(); jar(b, 0, 0, s);
    b.meshes(M, shadows).forEach(m => { m.castShadow = shadows; g.add(m); }); g.position.set(dx, 0, dz); pots.add(g); return g;
  });
  const L = { ...M, glowRed: M.glowRed.clone(), glowBlue: M.glowBlue.clone() }, b = new Bricks(); lantern(b, -.8, 0, -1); // 등이 가운데 오게
  b.meshes(L, shadows).forEach(m => lamp.add(m));
  // 번지는 빛과 반짝이는 별가루
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false, map: texture(17, 17, g => {
    g.clearRect(0, 0, 17, 17);
    for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) { const a = Math.max(0, 1 - Math.hypot(x - 8, y - 8) / 8.5); g.fillStyle = `rgba(255,${190 + Math.round(a * 60)},${70 + Math.round(a * 130)},${Math.min(1, a * 1.15).toFixed(3)})`; g.fillRect(x, y, 1, 1); }
  }, false) }));
  halo.position.set(-.3, 2.28, -.4); lamp.add(halo);
  const star = new THREE.MeshBasicMaterial({ color: '#ffe27a', fog: false }), dot = new THREE.BoxGeometry(.13, .13, .13);
  const stars = [[-.62, 2.75], [.58, 2.9], [.75, 2.2], [-.72, 2.05], [.45, 1.62], [-.4, 1.55], [0, 3.15]].map(([x, y]) => { const m = new THREE.Mesh(dot, star); m.position.set(x, y, .4); m.visible = false; lamp.add(m); return m; });
  const glows = [[L.glowRed, L.glowRed.emissive.clone(), new THREE.Color('#ffb45a')], [L.glowBlue, L.glowBlue.emissive.clone(), new THREE.Color('#9fd0ff')]];
  return {
    pots, lamp,
    // 창이 좁으면 양과 상자에 가리지 않는 안쪽 자리로. 세로로 긴 휴대폰에서는 화면 밖이라 보이지 않음
    place(aspect) {
      const [lx, lz, px, pz] = aspect >= .8 && aspect < 1.55 ? [-3.7, -74.3, 4, -73.6] : [-7.7, -72, 6.4, -73.5];
      lamp.position.set(lx, 0, lz); pots.position.set(px, 0, pz);
    },
    // k는 1에서 0으로 줄어드는 세기, t는 시간(초)
    shake(k, t) { list.forEach((g, i) => { g.rotation.z = Math.sin(t * (24 + i * 5) + i * 2) * .2 * k; g.rotation.x = Math.cos(t * (19 + i * 4) + i) * .07 * k; g.position.y = Math.abs(Math.sin(t * (17 + i * 3))) * .1 * k; }); },
    twinkle(k, t) {
      const beat = k ? .5 + .5 * Math.sin(t * 13) : 0, on = Math.min(1, k * 3);
      glows.forEach(([m, calm, hot]) => { m.emissive.copy(calm).lerp(hot, on * beat); m.emissiveIntensity = .75 + on * (beat * .75 - .35); }); halo.material.opacity = on * beat;
      stars.forEach((m, i) => { m.visible = on > 0 && Math.sin(t * 9 + i * 2.4) > .1; });
    },
  };
}

/* ---------- 글씨 판 ---------- */
export function signTexture(text, { w = 512, h = 128, bg = '#2b1a14', fg = '#f3d892', edge = '#d99a30', size = 64, vertical = false } = {}) {
  return texture(w, h, g => {
    rect(g, edge, 0, 0, w, h); rect(g, bg, 10, 10, w - 20, h - 20);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${size}px Galmuri11, sans-serif`;
    if (vertical) [...text].forEach((ch, i, a) => g.fillText(ch, w / 2, h * (i + .5 + .25) / (a.length + .5)));
    else g.fillText(text, w / 2, h / 2 + 4);
  }, false);
}

/* ---------- 월드 조립 ---------- */
export function buildWorld(scene, { shadows, signText }) {
  const T = makeTextures(), M = {}, r = rng(2027);
  for (const k of Object.keys(T)) M[k] = new THREE.MeshLambertMaterial({ map: T[k], vertexColors: true });
  M.rafter = new THREE.MeshLambertMaterial({ color: '#2f7567', vertexColors: true });
  M.glowRed = new THREE.MeshLambertMaterial({ color: '#d8322f', emissive: '#c8261f', emissiveIntensity: .75, vertexColors: true });
  M.glowBlue = new THREE.MeshLambertMaterial({ color: '#2f62b8', emissive: '#2453a8', emissiveIntensity: .75, vertexColors: true });

  const B = new Bricks();
  B.box('snow', -60, -1, -130, 60, 0, 30, { scale: .25 });
  // 돌길: 한 칸씩 굽은 길을 따라감
  for (let z = 7; z > -66; z--) {
    const c = Math.round(centerX(z) * 2) / 2, jag = r() < .3 ? .5 : 0, w = z < LAYOUT.gate ? 2.5 : 2.5;
    B.box('path', c - w - jag, -.5, z - 1, c + w + (r() < .3 ? .5 : 0), .06, z, { scale: .5 });
  }
  // 마당
  B.box('path', -5.5, -.5, -75, 5.5, .07, -62, { scale: .5 });

  // 양쪽 한옥
  const rows = [
    [-1, [[1.5, 8, 6], [-9.5, 10, 7], [-23.5, 8, 6], [-35, 9.5, 6.5]]],
    [1, [[-3, 9.5, 6.5], [-16, 8, 6], [-28, 10, 7], [-41.5, 8, 6]]],
  ];
  for (const [side, list] of rows) {
    let prev = 12;
    list.forEach(([z0, len, depth], i) => {
      let edge = side * -99;
      for (let k = -1.5; k <= len + 1.5; k += .5) edge = side > 0 ? Math.max(edge, centerX(z0 - k)) : Math.min(edge, centerX(z0 - k));
      const x = edge + side * 4.9;
      hanok(B, r, (d, l) => [x + side * d, z0 - l], len, depth, { uAxis: 'z', fancy: i === 1 });
      // 집 사이 돌담과 나무
      const gapA = prev, gapB = z0 + .6, wx = x + side * .6;
      if (gapA - gapB > .8) wall(B, wx, gapA, wx, gapB, 'z');
      const mid = (gapA + gapB) / 2;
      if (i && side < 0) persimmonTree(B, r, wx + side * 2.2, mid);
      if (i && side > 0) pine(B, r, wx + side * 2.6, mid, 6);
      if (i % 2 === (side > 0 ? 0 : 1)) jars(B, x - side * 1.5, z0 - len + .4);
      prev = z0 - len - .6;
    });
    const last = centerX(-52) + side * 5.4;
    wall(B, last, prev, last, LAYOUT.gate + .4, 'z');
  }
  // 뒤쪽 지붕들 (마을이 이어지는 느낌)
  for (const [x, z, l] of [[-19, -2, 9], [-20, -18, 11], [-18, -34, 9], [16, -8, 10], [18, -24, 9], [17, -40, 11]]) hanok(B, r, (d, k) => [x + (x > 0 ? d : -d), z - k], l, 6, { uAxis: 'z', h: 4.3 });
  for (const [x, z, h] of [[-14, 6, 7], [14, 4, 6], [-15, -47, 8], [14, -52, 7], [-12, -66, 8], [13, -70, 8], [-22, -60, 9], [23, -58, 9]]) pine(B, r, x, z, h);

  // 초롱
  for (let i = 0; i < 9; i++) { const z = -4 - i * 5.8, side = i % 2 ? 1 : -1; lantern(B, centerX(z) + side * 3.5, z, side); }

  // 대문
  const G = LAYOUT.gate;
  for (const s of [-1, 1]) {
    B.box('stone', s * 2.7, 0, G - 1.3, s * 3.6, .35, G + 1.3, { scale: .5 });
    B.box('pillar', s * 2.85, .35, G + .55, s * 3.4, 4.6, G + 1.1);
    B.box('pillar', s * 2.85, .35, G - 1.1, s * 3.4, 4.6, G - .55);
    B.box('plank', s * 2.6, .2, G - 2.9, s * 2.78, 3.9, G - .6);
    B.box('gold', s * 2.52, 2, G - 2.5, s * 2.6, 2.25, G - 2.25);
    wall(B, s * 3.6, G, s * 16, G, 'x');
  }
  B.box('dancheong', -3.7, 3.9, G + .5, 3.7, 4.6, G + 1.15, { scale: 1 });
  B.box('dancheong', -3.7, 3.9, G - 1.15, 3.7, 4.6, G - .5, { scale: 1 });
  for (let x = -4.6; x < 4.6; x += .55) B.box('rafter', x, 4.6, G - 1.9, x + .24, 4.84, G + 1.9);
  let gy = 4.8;
  for (let i = 0; i < 6; i++) {
    const w = 2.5 * (1 - i / 6), n = 2.5 * (1 - (i + 1) / 6), th = .28 + i * .08, L = 5.3 - i * .06;
    B.box('tile', -L, gy, G - w, L, gy + th, G + w);
    if (i < 2) for (const s of [-1, 1]) B.box('tile', s * (L - .9), gy + th - .04, G - w - .02, s * L, gy + th + .2 - i * .07, G + w + .02);
    for (const s of [-1, 1]) for (let x = -L + .2; x < L - 1; x += 1.7) if (r() < .7) B.box('snow', x, gy + th, G + s * (n + .02), x + 1 + r() * .7, gy + th + .1, G + s * (n + (w - n) * .8));
    gy += th;
  }
  B.box('tile', -5, gy - .05, G - .36, 5, gy + .4, G + .36);
  B.box('plaster', -4.9, gy + .1, G - .38, 4.9, gy + .2, G + .38);
  B.box('snow', -4.7, gy + .4, G - .3, 4.7, gy + .52, G + .3);
  for (const s of [-1, 1]) B.box('tile', s * 4.7, gy - .05, G - .42, s * 5.25, gy + .85, G + .42);

  // 마당 뒤의 본채
  hanok(B, r, (d, l) => [-7 + l, -76.5 - d], 14, 7, { uAxis: 'x', h: 4.4, fancy: true, layers: 7 });
  wall(B, -11, G, -11, -84, 'z'); wall(B, 11, G, 11, -84, 'z');
  lantern(B, 5, -66, 1);
  const toys = makeToys(scene, M, shadows);
  // 상자를 올린 단
  const C = LAYOUT.chest;
  B.box('stone', -2, 0, C - 1.6, 2, .3, C + 1.6, { scale: .5 });
  B.box('stone', -1.3, .3, C - 1.05, 1.3, .6, C + 1.05, { scale: .5 });

  for (const m of B.meshes(M, shadows)) scene.add(m);

  // 현판과 입춘첩
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, .95), new THREE.MeshLambertMaterial({ map: signTexture(signText, { w: 640, h: 132, size: 58 }) }));
  sign.position.set(0, 4.28, G + 1.3); sign.rotation.x = .06; scene.add(sign);
  for (const [s, t] of [[-1, '새해복많이'], [1, '받으세요']]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.5, 2.1), new THREE.MeshLambertMaterial({ map: signTexture(t, { w: 96, h: 400, bg: '#f7efdd', fg: '#23201e', edge: '#c8443b', size: 60, vertical: true }) }));
    p.position.set(s * 3.125, 2.4, G + 1.115); scene.add(p);
  }

  sky(scene, r);
  return { chest: makeChest(scene, T), toys };
}

/* ---------- 하늘, 해, 산, 구름 ---------- */
function sky(scene, r) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 24), new THREE.MeshBasicMaterial({
    side: THREE.BackSide, fog: false, depthWrite: false,
    map: texture(4, 64, g => {
      const stops = [[0, '#3f83c2'], [.27, '#79b3df'], [.37, '#b9d8ea'], [.42, '#ffdcae'], [.47, '#ffb878'], [.5, '#ff9f66'], [1, '#f7dcc4']];
      const c = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
      for (let y = 0; y < 64; y++) {
        const t = y / 63; let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
        c.copy(a.set(stops[i][1])).lerp(b.set(stops[i + 1][1]), Math.min(1, (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0])));
        g.fillStyle = `#${c.getHexString()}`; g.fillRect(0, y, 4, 1);
      }
    }, false),
  }));
  dome.renderOrder = -10; scene.add(dome);
  const basic = c => new THREE.MeshBasicMaterial({ color: c, fog: false });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), basic('#fff4d2'));
  sun.position.set(26, 45, -230); scene.add(sun);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(27, 27), new THREE.MeshBasicMaterial({ color: '#ffe0a3', transparent: true, opacity: .45, fog: false, depthWrite: false }));
  halo.position.set(26, 45, -232); scene.add(halo);
  // 산 능선: 멀수록 옅게
  const box = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4();
  [['#c4cfda', '#eef2f6', -215, 30, 7], ['#94a9ba', '#e3ebf2', -180, 25, 5], ['#64808f', '#d6e2ea', -150, 14, 4]].forEach(([c, s, z, h, st], k) => {
    const n = Math.ceil(320 / st), body = new THREE.InstancedMesh(box, basic(c), n), cap = new THREE.InstancedMesh(box, basic(s), n);
    for (let i = 0; i < n; i++) {
      const x = -160 + i * st, y = Math.round((h * (.55 + .3 * Math.sin(i * .37 + k * 2) + .2 * Math.sin(i * .91 + k)) + r() * 2) / 1.5) * 1.5, t = Math.max(1.5, y * .22);
      body.setMatrixAt(i, m4.makeScale(st, y, 4).setPosition(x, y / 2, z));
      cap.setMatrixAt(i, m4.makeScale(st, t, 4.2).setPosition(x, y + t / 2, z));
    }
    scene.add(body, cap);
  });
  const clouds = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: .82 }), 34);
  for (let i = 0; i < 34; i++) clouds.setMatrixAt(i, m4.makeScale(10 + Math.floor(r() * 4) * 6, 2.5, 8 + Math.floor(r() * 3) * 5).setPosition(-150 + r() * 300, 62 + r() * 6, -190 + r() * 170));
  scene.add(clouds);
}

/* ---------- 상자 ---------- */
function makeChest(scene, T) {
  const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ map: T.plank }), dark = new THREE.MeshLambertMaterial({ map: T.wood }), gold = new THREE.MeshLambertMaterial({ map: T.gold }), inside = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
  const add = (parent, m, w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; parent.add(b); return b; };
  add(g, wood, 1.6, .85, 1.1, 0, .425, 0);
  for (const x of [-.76, .76]) for (const z of [-.51, .51]) add(g, dark, .14, .88, .14, x, .44, z);
  add(g, dark, 1.64, .12, 1.14, 0, .06, 0); add(g, dark, 1.64, .1, 1.14, 0, .8, 0);
  const glow = add(g, inside, 1.4, .02, .9, 0, .862, 0); glow.castShadow = false;
  const lid = new THREE.Group(); lid.position.set(0, .86, -.55); g.add(lid);
  add(lid, wood, 1.6, .42, 1.1, 0, .21, .55); add(lid, dark, 1.64, .1, 1.14, 0, .06, .55); add(lid, dark, 1.64, .08, 1.14, 0, .4, .55);
  add(lid, gold, .26, .34, .1, 0, .06, 1.15); add(lid, dark, .08, .1, .02, 0, .02, 1.205);
  const light = new THREE.PointLight('#ffcf7a', 0, 7, 1.6); light.position.set(0, 1.3, .2); g.add(light);
  g.position.set(0, .6, LAYOUT.chest); scene.add(g);
  return { group: g, lid, light, setOpen(t) { lid.rotation.x = -t * 1.75; light.intensity = t * 16; } };
}
