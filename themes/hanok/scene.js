// 한옥마을 테마: 눈을 뜨면 한복 입은 빨간 양이 있고, 한옥거리를 따라가면 상자가 나옵니다.
//
// 새 테마를 만들 때는 themes/<이름>/scene.js 에서 두 가지만 내보내면 됩니다.
//   text  화면에 나오는 말
//   play  장면을 만들고 { closeChest() } 를 돌려주는 함수. 상자를 열 때 showChest()를 부릅니다.
import * as T from '../../vendor/three.min.js';
import { buildWorld, centerX, LAYOUT } from './world.js?v=15'; // world.js를 고치면 이 숫자도 올려 주세요
import { makeSheep } from './sheep.js';
import { sound, makeTrail } from './steps.js';

export const text = {
  hello: '일어나세요. 새해 아침이에요!',
  tap: '화면을 누르면 눈을 떠요!',
  speaker: '빨간 양',
  sign: '새해 한옥마을', // 대문 현판
  // 눈을 뜬 뒤 차례로 하는 말. '다음'을 누르면 넘어가고, 마지막 말에서 따라감
  wake: ['일어났구나! 새해 복 많이 받아!', '저 끝 마당에 새해 선물 상자를 준비했어!', '나만 따라와!'],
  arrive: '여기야! 상자 안에 선물을 넣어 뒀어. 열어 봐.',
  again: '또 필요하면 언제든 열어 봐.',
  chest: '새해 상자',
  hurry: '빨리와!',          // 숨은 대사: 걸어가는 도중에 양을 누르면
  // 숨은 대사: 상자를 닫은 뒤에 양을 누르면 하나씩 무작위로. 줄을 더하거나 빼도 됩니다.
  chat: ['내 양털은 안돼!', '내 색동저고리 예쁘지!', '새해 복 많이 받아!', '같이 재밌게 마크하자!'],
  house: '쉿! 사실 저긴 모르는 사람 집이야!', // 숨은 대사: 상자를 닫은 뒤에 마당 뒤의 집을 누르면
};

const BLINK = [[0, 0], [1.5, 0], [2.2, .3], [2.55, .02], [2.9, .05], [3.5, .52], [3.75, .2], [4.7, 1]];
function eyeAt(t) {
  for (let i = 1; i < BLINK.length; i++) if (t < BLINK[i][0]) { const [a, x] = BLINK[i - 1], [b, y] = BLINK[i], k = (t - a) / (b - a); return x + (y - x) * k * k * (3 - 2 * k); }
  return 1;
}

export async function play({ $, calm, touch, say, showChest, setEyes }) {
  await Promise.race([document.fonts.load('bold 60px Galmuri11', text.sign + '새해복많이받으세요'), new Promise(r => setTimeout(r, 2500))]);

  const small = Math.min(innerWidth, innerHeight) < 600, shadows = !small;
  const renderer = new T.WebGLRenderer({ canvas: $('world'), antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 1.75));
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); scene.fog = new T.Fog('#f3dcc6', 34, 118);
  const camera = new T.PerspectiveCamera(56, 1, .05, 600);
  scene.add(new T.HemisphereLight('#dcebf8', '#c7b2a2', 2.3));
  const sun = new T.DirectionalLight('#ffd9a6', 2.5); scene.add(sun, sun.target);
  sun.castShadow = shadows; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });

  const { chest, toys } = buildWorld(scene, { shadows, signText: text.sign });
  const sheep = makeSheep(); sheep.root.traverse(o => { if (o.isMesh && !shadows) o.castShadow = false; }); scene.add(sheep.root);

  const trail = makeTrail(scene);

  // 눈송이
  const N = small ? 260 : 520, flakes = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { flakes[i * 3] = Math.random() * 36 - 18; flakes[i * 3 + 1] = Math.random() * 14; flakes[i * 3 + 2] = Math.random() * 36 - 30; }
  const snowGeo = new T.BufferGeometry(); snowGeo.setAttribute('position', new T.Float32BufferAttribute(flakes, 3));
  const snow = new T.Points(snowGeo, new T.PointsMaterial({ color: '#ffffff', size: .075, fog: false })); snow.frustumCulled = false; scene.add(snow);

  // 느린 PC에서는 화질을 한 단계씩 낮춰 부드럽게 함
  let slow = 0, count = 0, level = 0;
  function lighten(gap) {
    if (level > 3 || gap > 1) return;
    slow += gap;
    if (++count < 20) return;
    if (slow / count > .042) {
      level++;
      if (level === 2) { sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
      else { renderer.setPixelRatio(renderer.getPixelRatio() * .72); resize(); }
    }
    slow = count = 0;
  }

  let redraw = 2;
  const resize = () => { redraw = 2; const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < .8 ? 70 : w / h < 1.2 ? 62 : 54; camera.updateProjectionMatrix(); toys.place(w / h); };
  addEventListener('resize', resize); resize();

  // 브라우저는 한 번 눌러야 소리를 내 주므로, 눈을 감고 기다렸다가 누르면 노래와 함께 눈을 뜸
  let asleep = location.hash !== '#chest';
  function openEyes(e) {
    if (!asleep || ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    asleep = false; $('tap').hidden = true; sound.play();
  }
  if (asleep) { ['pointerup', 'click', 'keydown'].forEach(t => addEventListener(t, openEyes)); }

  /* 상태: wake(얼굴이 코앞) → ready → turn → walk → arrive → open */
  let snap = true, mode = "wake", clock = 0, s = 0, v = 0, boost = 0, turn = 0, lid = 0, lidGoal = 0, back = 0;
  const START = 3.3, END = START - LAYOUT.stop, GAP = 5.3;          // 카메라가 걷는 거리
  const seat = { x: -2.9, z: LAYOUT.chest + 1.7 };                 // 양이 마지막에 서는 자리 (세로 화면에서는 상자 가까이)
  const pos = new T.Vector3(), look = new T.Vector3(), goal = new T.Vector3(), aim = new T.Vector3();
  const ease = k => k * k * (3 - 2 * k), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  const label = () => { $('sound').textContent = sound.on ? '소리 켜짐' : '소리 꺼짐'; $('sound').setAttribute('aria-pressed', sound.on); };
  $('sound').onclick = () => { sound.toggle(); label(); }; label();
  const tell = i => i < text.wake.length - 1 ? say(text.wake[i], '다음', () => tell(i + 1)) : say(text.wake[i], '따라가기', follow);
  function follow() { sound.play(); mode = 'turn'; $('bar').hidden = false; }
  function arrive() {
    mode = 'arrive'; $('hint').hidden = true; $('skip').hidden = true; $('bar').hidden = false; // 소리 버튼은 남겨 둠
    say(text.arrive, '상자 열기', open);
  }
  let opened = false;
  function open() { if (!opened) { opened = true; sound.finale(); } mode = 'open'; lidGoal = 1; setTimeout(showChest, 900); }
  function jump() { s = END; v = 0; turn = 1; $('talk').hidden = true; if (mode === 'wake') wakeUp(); arrive(); snap = true; }
  function wakeUp() { setEyes(1); document.body.classList.remove('asleep'); }
  const world = { closeChest() { lidGoal = 0; mode = 'arrive'; say(text.again, '상자 열기', open); } };
  $('skip').onclick = jump;

  // 스크롤, 밀기, 방향키로 걸음 조절. 스크롤과 밀기는 위아래 어느 쪽이든 빨라짐. 꾹 누르기는 아래에
  const push = d => { if (mode === 'walk') boost = clamp(boost + d, -6, 3.5); }; // 아무리 밀어도 거리를 건너뛰지 않게
  addEventListener('wheel', e => push(Math.abs(e.deltaY) * .006), { passive: true });
  let ty = null;
  addEventListener('touchstart', e => { ty = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', e => { const y = e.touches[0].clientY; if (ty !== null) push(Math.abs(ty - y) * .025); ty = y; }, { passive: true });
  const keys = new Set();
  const FWD = ['w', 'ㅈ', 'arrowup'], BACK = ['s', 'ㄴ', 'arrowdown'];
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (FWD.includes(k) || BACK.includes(k)) keys.add(k); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
  // 양이 아닌 곳을 꾹 누르고 있으면 빨리 걸음 (휴대폰에서 계속 밀기 힘들어서)
  let holding = null, ground = false;
  const letGo = e => { if (!e || e.pointerId === holding) holding = null; };
  $('world').addEventListener('pointerdown', e => {
    if (holding !== null || e.button || mode !== 'walk' && mode !== 'turn') return;
    point(e); ground = !onSheep(); if (ground) holding = e.pointerId;
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, letGo);
  addEventListener('blur', () => letGo()); document.addEventListener('visibilitychange', () => letGo());
  $('world').addEventListener('contextmenu', e => { if (touch) e.preventDefault(); }); // 길게 눌러도 메뉴가 뜨지 않게
  // 상자를 직접 눌러도 열림. 양을 누르면 숨은 대사
  let called = 0, hop = 0, deck = [], lastLine = '';
  const spot = new T.Vector3();
  // 몸통과 머리 둘레를 누르면 양을 누른 것. 휴대폰에서도 누르기 쉽게 조금 넉넉히
  const onSheep = () => ray.ray.distanceToPoint(spot.copy(sheep.root.position).setY(.7)) < .75 || ray.ray.distanceToPoint(sheep.head.localToWorld(spot.set(0, 1.5, 4))) < .42;
  // 장독대, 등, 집
  let shaking = 0, shining = 0;
  const touching = (o, x, y, z, r) => ray.ray.distanceToPoint(spot.copy(o.position).add(aimAt.set(x, y, z))) < r, aimAt = new T.Vector3();
  function onHouse() { const { origin: o, direction: d } = ray.ray, t = (-76 - o.z) / d.z, x = o.x + d.x * t, y = o.y + d.y * t; return t > 0 && Math.abs(x) < 8 && y > 0 && y < 8.6; }
  // 네 마디를 다 들을 때까지 같은 말이 나오지 않고, 연달아 같은 말도 하지 않음
  function chatLine() {
    if (!deck.length) { deck = [...text.chat].sort(() => Math.random() - .5); if (deck.length > 1 && deck.at(-1) === lastLine) deck.unshift(deck.pop()); }
    return lastLine = deck.pop();
  }
  const ray = new T.Raycaster(), ptr = new T.Vector2();
  const point = e => { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ptr, camera); };
  $('world').addEventListener('click', e => {
    if (mode !== 'arrive' && mode !== 'walk') return;
    point(e);
    if (mode === 'walk') { if (!ground && onSheep()) { called = 1.9; hop = 1; say(text.hurry); } }
    else if (ray.intersectObject(chest.group, true).length) $('next').click();
    else if (!opened) return;                                      // 나머지는 상자를 한 번 열었다 닫은 뒤에만
    else if (onSheep()) { hop = 1; say(chatLine(), '상자 열기', open); }
    else if (touching(toys.pots, .45, .5, .45, 1.05)) { shaking = 1; [0, 90, 200, 330, 480].forEach((t, i) => setTimeout(() => sound.step(.2 - i * .03, 620 + i % 2 * 260), t)); }
    else if (touching(toys.lamp, 0, 2.28, 0, .75)) { shining = 1; }
    else if (onHouse()) { called = 1.3; say(text.house, '상자 열기', open); }
  });

  /* 걸음: 몇 칸마다 한 발을 디디는지 */
  const STRIDE = 1.85, HOOF = .62;
  let sway = 0, foot = 0, hoof = 0, twist = 0;
  let last = performance.now();
  function frame(now) {
    const gap = (now - last) / 1000, dt = Math.min(.25, gap); last = now; if (!asleep) clock += dt; // 느린 PC에서도 같은 시간에 진행
    lighten(gap);
    let speed = 0;

    if (mode === 'wake') {
      const e = eyeAt(clock);
      setEyes(e);
      if (clock > 1.5) document.body.classList.remove('asleep');
      if (clock > 7.2) { mode = 'ready'; tell(0); $('bar').hidden = false; }
    }
    if (mode !== 'wake') back = Math.min(1, back + dt / 1.1);
    if (mode === 'turn') {
      turn = Math.min(1, turn + dt / .9); speed = 1.2;
      if (turn >= 1) { mode = 'walk'; $('hint').hidden = false; $('hint').textContent = touch ? '화면을 꾹 누르고 있으면 더 빨리 걸어요' : '스크롤하거나 W 키를 누르면 더 빨리 걸어요'; }
    }
    if (mode === 'walk') {
      if (holding !== null || FWD.some(k => keys.has(k))) push(dt * 14); if (BACK.some(k => keys.has(k))) push(-dt * 22);
      boost *= Math.exp(-dt * 1.5);
      const want = clamp(4 + boost, -3, 7.5) * clamp((END - s) / 5 + .22, .22, 1);
      v += (want - v) * Math.min(1, dt * 3.5); s = clamp(s + v * dt, 0, END); speed = Math.abs(v);
      if (s > 14) $('hint').hidden = true;
      if (s >= END - .05) arrive();
    }
    const pct = Math.round(s / END * 100), bar = document.querySelector('.walk');
    bar.firstElementChild.style.clipPath = `inset(0 ${100 - pct}% 0 0)`; bar.setAttribute('aria-valuenow', pct);

    /* 양 */
    const camZ = START - s, near = ease(clamp((s - (END - 11)) / 9.5, 0, 1));
    const lead = ease(clamp(s / 5, 0, 1)) * (GAP - START);
    let z = camZ - START - lead, x = centerX(z) + (camera.aspect < .8 ? .3 : .85) * ease(clamp(s / 6, 0, 1));
    const tall = camera.aspect < .8; seat.x = tall ? -1.75 : -2.9;
    x += (seat.x - x) * near; z += (seat.z - z) * near;
    const ahead = centerX(z - .6) - centerX(z + .6);
    // 0이면 카메라를 봄, PI면 앞을 봄. 도착하면 다시 돌아봄
    const face = .06 + .56 * ease(back);                             // 물러나며 몸을 살짝 틀어 한복을 보여 줌
    let heading = face + (Math.PI - face) * ease(turn) - ahead * .8 * turn;
    const round = ease(clamp((s - (END - 2.6)) / 2.4, 0, 1));
    heading = heading * (1 - round) + (Math.PI * 2 + .42) * round;
    // 가끔 잘 따라오나 뒤돌아봄
    called = Math.max(0, called - dt); hop = Math.max(0, hop - dt * 2);
    const glance = mode === 'walk' && called ? 1 : mode === 'walk' && near < .1 && s > 5 ? ease(clamp((Math.sin(s * .29 - 1.2) - .55) * 5, 0, 1)) : 0;
    twist += (glance - twist) * Math.min(1, dt * 5); heading += twist * .5;
    sheep.root.position.set(x, .06 + Math.sin(hop * Math.PI) * .3, z); sheep.root.rotation.y = heading;
    sheep.update(clock, dt, mode === 'arrive' || mode === 'open' ? 0 : mode === 'ready' && back < 1 ? 1.4 : speed);
    const yaw = mode === 'wake' ? -face + Math.sin(clock * .8) * .05 : mode === 'ready' ? .2 * back - face + Math.sin(clock * .9) * .1 : mode === 'arrive' && called ? Math.sin(clock * 11) * .4 : glance * 1.6;
    sheep.head.rotation.y += (yaw - sheep.head.rotation.y) * Math.min(1, dt * (mode === 'walk' ? 6 : 9));
    const tilt = mode === 'ready' ? Math.sin(clock * 1.3) * .07 : mode === 'wake' ? Math.sin((clock - 1.5) * 1.5) * .13 : 0; // 갸웃
    sheep.head.rotation.z += (tilt - sheep.head.rotation.z) * Math.min(1, dt * 9);
    sheep.head.rotation.x = speed > .5 ? Math.sin(clock * 9) * .03 : 0;

    /* 양 발자국: 네 발을 번갈아 디딤 */
    if (mode === 'walk' && Math.floor(s / HOOF) !== hoof) {
      hoof = Math.floor(s / HOOF);
      const side = hoof % 2 ? 1 : -1, end = hoof % 4 < 2 ? .3 : -.5, c = Math.cos(heading), q = Math.sin(heading);
      if (v > 0) trail.print(x + c * side * .2 + q * end, z - q * side * .2 + c * end, heading);
      sound.step(.035, 2600);
    }
    trail.update(dt);

    /* 카메라 */
    const up = ease(turn);
    // 내 걸음: 한 발마다 위아래로 한 번, 두 발마다 좌우로 한 번 흔들림
    const phase = s / STRIDE * Math.PI;
    sway += ((mode === 'walk' && !calm ? clamp(speed / 3.4, 0, 1.25) : 0) - sway) * Math.min(1, dt * 5);
    if (mode === 'walk' && Math.floor(s / STRIDE) !== foot) { foot = Math.floor(s / STRIDE); sound.step(.13, 1100); }
    if (mode === 'wake') {
      // 눈앞에 바짝 다가온 양 얼굴
      const narrow = camera.aspect < .8, d = narrow ? .74 : .56;
      sheep.root.updateMatrixWorld(true);
      sheep.head.localToWorld(aim.set(0, 1.5, 7.5));
      goal.set(aim.x + .02, aim.y - .015 + Math.sin(clock * 1.1) * .006, aim.z + d - .05 * ease(clamp((clock - 2.8) / 3, 0, 1)));
      snap = true;
    } else if (mode === 'ready') {
      const portrait = camera.aspect < .8;
      goal.set(portrait ? .2 : .5, 1.12 + Math.sin(clock * 1.1) * .012, portrait ? 3.7 : 3.2);
      aim.set(portrait ? -.1 : -.12, portrait ? .42 : .52, 0);
    } else {
      goal.set(centerX(camZ) * up + .5 * (1 - up), 1.12 + .83 * up, camZ);
      const lz = camZ - 9;
      aim.set((centerX(lz) + centerX(camZ - 5)) / 2, 1.55 - .1 * up, lz);
      if (near > 0) aim.lerp(new T.Vector3(tall ? -.75 : -.55, tall ? .7 : 1.15, LAYOUT.chest), near);
      if (lidGoal) goal.lerp(new T.Vector3(0, 2.7, LAYOUT.chest + 4.3), ease(lid));
      if (lidGoal) aim.lerp(new T.Vector3(0, 1.1, LAYOUT.chest), ease(lid));
    }
    const k = snap ? 1 : 1 - Math.exp(-dt * (mode === 'walk' ? 7 : mode === 'ready' ? 3.2 : 4)); snap = false;
    pos.lerp(goal, k); look.lerp(aim, k);
    const lift = Math.abs(Math.sin(phase)) * .095 * sway, side = Math.cos(phase) * .06 * sway;
    camera.position.set(pos.x + side, pos.y + lift - .03 * sway, pos.z);
    camera.lookAt(look.x + side * .4, look.y + lift * .35, look.z); camera.rotateZ(-side * .16);

    lid += (lidGoal - lid) * Math.min(1, dt * 4); chest.setOpen(ease(clamp(lid, 0, 1)));
    if (shaking) { shaking = Math.max(0, shaking - dt / 1.2); toys.shake(shaking, clock); }
    if (shining) { shining = Math.max(0, shining - dt / 3.2); toys.twinkle(shining, clock); }

    /* 빛과 눈 */
    sun.target.position.set(pos.x, 0, pos.z - 12); sun.position.set(pos.x + 22, 30, pos.z - 2);
    for (let i = 0; i < N; i++) { const a = i * 3; flakes[a + 1] -= dt * (.7 + (i % 5) * .12); flakes[a] += Math.sin(clock + i) * dt * .15; if (flakes[a + 1] < 0) flakes[a + 1] += 14; }
    snowGeo.attributes.position.array.set(flakes); snowGeo.attributes.position.needsUpdate = true; snow.position.set(pos.x, 0, pos.z);

    // 상자를 다 연 뒤에는 화면이 멈춰 있으므로 그리지 않아 배터리를 아낌
    if (mode !== 'open' || $('chest').hidden || lid < .995) redraw = 2;
    if (redraw-- > 0) renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  if (location.hash === '#chest') { jump(); try { history.replaceState(null, '', location.pathname + location.search); } catch {} } // 새로고침하면 처음부터
  sound.preload();
  requestAnimationFrame(frame);
  // 점검용: 주소 뒤에 ?debug 를 붙였을 때만
  if (location.search === '?debug') window.__village = { get mode() { return mode; }, go(p) { if (mode === 'wake') { wakeUp(); $('bar').hidden = false; } $('talk').hidden = true; mode = 'walk'; turn = 1; s = p * END; v = 0; snap = true; }, info: () => renderer.info.render };
  return world;
}
