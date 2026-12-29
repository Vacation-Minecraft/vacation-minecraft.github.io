// 한복 입은 빨간 양. 단위는 픽셀(16픽셀 = 1블록)이고 마지막에 1/16로 줄입니다.
import * as THREE from '../../vendor/three.min.js';
import { texture, speckle } from './world.js';

const RED = ['#b5313a', '#bd363e', '#c43c43', '#ae2c36'], SKIN = ['#d3bdb0', '#dac6ba', '#ccb5a8'];
const GOLD = '#efb244', MAROON = ['#6b1732', '#731b38', '#63132d'], WHITE = '#efe6dc';
const lam = map => new THREE.MeshLambertMaterial({ map });
const px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const noise = (w, h, colors, seed, cell = 2) => lam(texture(w, h, g => speckle(g, w, h, colors, seed, cell), false));

function box(parent, w, h, d, x, y, z, mats) {
  // mats: 하나의 재질 또는 { side, front, back, top, bottom }
  const list = mats.isMaterial ? mats : [mats.side, mats.side, mats.top || mats.side, mats.bottom || mats.side, mats.front || mats.side, mats.back || mats.side];
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), list);
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}

export function makeSheep() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wool = noise(24, 20, RED, 21), woolTop = noise(24, 32, ['#c8404a', '#bf3841', '#cd464e', '#b9333c'], 22), skin = noise(8, 16, SKIN, 23);
  const hoof = noise(8, 4, ['#54403a', '#4c3934'], 24);

  // 몸통
  box(body, 12.4, 10, 18, 0, 15.4, -2.5, { side: wool, top: woolTop });

  // 저고리
  const jacket = ['#cb3340', '#c42d3a', '#d23a46'];
  const hem = (g, w, h) => {
    px(g, GOLD, 0, h - 2, w, 2);
    for (let x = 3; x < w - 4; x += 9) { px(g, GOLD, x + 2, h - 7, 2, 2); px(g, GOLD, x, h - 5, 2, 2); px(g, GOLD, x + 4, h - 5, 2, 2); }
  };
  const jSide = lam(texture(12, 26, (g, w, h) => { speckle(g, w, h, jacket, 25, 2); hem(g, w, h); }, false));
  const jFront = lam(texture(32, 26, (g, w, h) => {
    speckle(g, w, h, jacket, 26, 2); hem(g, w, h);
    // 깃: 흰 동정, 자주색 깃, 금색 테두리
    for (let i = 0; i < 20; i++) {
      const l = 1 + i * .72, rr = 30 - i * .72;
      px(g, GOLD, Math.round(l) - 2, i, 1, 2); px(g, '#6b1732', Math.round(l) - 1, i, 3, 2); px(g, WHITE, Math.round(l) + 2, i, 2, 2);
      px(g, WHITE, Math.round(rr) - 3, i, 2, 2); px(g, '#6b1732', Math.round(rr) - 1, i, 3, 2); px(g, GOLD, Math.round(rr) + 2, i, 1, 2);
    }
  }, false));
  box(body, 13.6, 10.4, 5.4, 0, 14.9, 5, { side: jSide, front: jFront, top: noise(28, 12, jacket, 27) });

  // 자주색 덮개
  const frame = (g, w, h) => { px(g, GOLD, 0, 0, w, 2); px(g, GOLD, 0, h - 2, w, 2); px(g, GOLD, 0, 0, 2, h); px(g, GOLD, w - 2, 0, 2, h); };
  const capeSide = lam(texture(28, 48, (g, w, h) => {
    speckle(g, w, h, MAROON, 28, 2); frame(g, w, h);
    const cx = 14, cy = 24;
    for (const [dx, dy] of [[0, -5], [0, 5], [-5, 0], [5, 0]]) { px(g, GOLD, cx + dx - 2, cy + dy - 1, 4, 3); px(g, GOLD, cx + dx - 1, cy + dy - 2, 2, 5); }
    px(g, GOLD, cx - 1, cy - 1, 2, 2);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = sx > 0 ? 5 : w - 6, y = sy > 0 ? 5 : h - 6;
      for (let i = 0; i < 6; i++) { px(g, GOLD, x + sx * i, y); px(g, GOLD, x, y + sy * i); }
      for (let i = 0; i < 3; i++) px(g, GOLD, x + sx * (2 + i), y + sy * 3);
      px(g, GOLD, x + sx * 5, y + sy); px(g, GOLD, x + sx * 5, y + sy * 2);
    }
  }, false));
  const capeTop = lam(texture(48, 28, (g, w, h) => { speckle(g, w, h, MAROON, 29, 2); px(g, GOLD, 0, 0, w, 2); px(g, GOLD, 0, h - 2, w, 2); }, false));
  box(body, 13.2, 11.4, 6.6, 0, 15.2, -.9, { side: capeSide, top: capeTop, front: noise(8, 8, MAROON, 30), back: noise(8, 8, MAROON, 31) });

  // 고름(리본)
  const bow = noise(8, 8, ['#7d1f3b', '#741a35', '#85253f'], 32), bow2 = noise(4, 14, ['#6b1732', '#731b38'], 33);
  const knot = new THREE.Group(); knot.position.set(0, 10.6, 8.2); body.add(knot);
  box(knot, 1.7, 2.1, 1.5, 0, 0, .2, bow);
  box(knot, 2.7, 2.5, 1.2, -2, .1, 0, bow).rotation.z = -.08; box(knot, 2.7, 2.5, 1.2, 2, .1, 0, bow).rotation.z = .08;
  const tails = [[-1, 5.6, .08], [1.1, 7, -.08]].map(([x, len, a]) => { const p = new THREE.Group(); p.position.set(x, -.6, .1); p.rotation.z = a; box(p, 1.5, len, .5, 0, -len / 2, 0, bow2); knot.add(p); return p; });

  // 다리와 색동 소매
  const stripes = ['#d9578f', '#f0b23e', '#439a74', '#4e9ad8', '#6a359f'];
  const sleeve = lam(texture(10, 20, (g, w, h) => { stripes.forEach((c, i) => { px(g, c, 0, i * 4, w, 4); for (let x = 0; x < w; x += 2) if ((x + i) % 4 < 2) px(g, 'rgba(0,0,0,.06)', x, i * 4, 2, 4); }); }, false));
  const cuff = noise(10, 8, RED, 34);
  const legs = [[-3.2, 5, true], [3.2, 5, true], [-3.2, -8, false], [3.2, -8, false]].map(([x, z, front]) => {
    const p = new THREE.Group(); p.position.set(x, 11.5, z); root.add(p);
    box(p, 4, 10.4, 4, 0, -5, 0, skin); box(p, 4.1, 1.6, 4.1, 0, -10.7, 0, hoof);
    if (front) box(p, 5.2, 7, 5, 0, -5.3, 0, sleeve); else box(p, 5, 4.4, 5, 0, -1.8, 0, cuff);
    return p;
  });

  // 머리
  const head = new THREE.Group(); head.position.set(0, 18.6, 6.4); root.add(head);
  box(head, 8.4, 8.8, 6.4, 0, 1.8, 2.6, { side: wool, top: woolTop });
  const K = '#15100f', W = '#ffffff', S = '#d6c2b6', R = '#b9343d', P = '#eba7a4', Q = '#d98e8d', D = '#c2aa9c';
  const map = [[R, R, R, R, R, R], [S, S, S, S, S, S], [K, W, S, S, W, K], [S, S, S, S, S, S], [R, S, P, P, S, R], [R, S, Q, Q, D, R]];
  const face = lam(texture(6, 6, g => map.forEach((row, y) => row.forEach((c, x) => px(g, c, x, y))), false));
  box(head, 7, 7.2, 1.8, 0, 1.5, 6.6, { side: wool, front: face, top: woolTop });
  // 눈꺼풀: 깜빡일 때만 보임
  const lids = [-2.33, 2.33].map(x => { const l = box(head, 2.36, 1.24, .1, x, 2.1, 7.52, lam(texture(1, 1, g => px(g, '#c0a99c', 0, 0), false))); l.visible = false; return l; });

  root.scale.setScalar(1 / 16);
  let walk = 0;
  return {
    root, head,
    update(t, dt, speed) {
      walk += dt * speed * 2.6;
      const amp = Math.min(1, speed / 3) * .62, s = Math.sin(walk);
      legs[0].rotation.x = s * amp; legs[3].rotation.x = s * amp; legs[1].rotation.x = -s * amp; legs[2].rotation.x = -s * amp;
      body.position.y = Math.abs(Math.cos(walk)) * amp * .9 + Math.sin(t * 1.8) * .12;
      tails.forEach((p, i) => { p.rotation.x = -Math.abs(s) * amp * .5 + Math.sin(t * 2 + i) * .03; });
      const blink = (t % 3.7) < .13; lids.forEach(l => { l.visible = blink; });
    },
  };
}
