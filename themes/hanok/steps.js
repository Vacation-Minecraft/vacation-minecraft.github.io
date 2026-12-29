// 발소리, 음악, 눈 발자국
import * as THREE from '../../vendor/three.min.js';

/* ---------- 발소리: 파일 없이 짧은 잡음으로 만듦 ---------- */
let audio = null, noise = null, on = true;
try { on = localStorage.getItem('sound') !== 'off'; } catch {}

/* ---------- 음악: 라데츠키 행진곡 8비트 ---------- */
const LOOP = [6.1692, 61.5538], VOLUME = .3;                       // 되풀이할 구간(초)
const files = {};
let song = null, wanted = false;                                  // wanted: 걷는 중이라 음악이 나와야 함
const load = name => files[name] ||= fetch(new URL(name, import.meta.url)).then(r => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); }).catch(e => { delete files[name]; throw e; });
const decoded = {};
const clip = name => decoded[name] ||= load(name).then(b => audio.decodeAudioData(b.slice(0))).catch(e => { delete decoded[name]; throw e; });
function begin(buffer, volume, options) {
  const n = audio.createBufferSource(), g = audio.createGain();
  n.buffer = buffer; Object.assign(n, options); g.gain.value = volume; n.connect(g).connect(audio.destination); n.start();
  return { n, g };
}
function fade(sec) {
  if (!song) return;
  const { n, g } = song, t = audio.currentTime; song = null;
  g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + sec); n.stop(t + sec + .05);
}
async function startSong() {
  try {
    const b = await clip('march.mp3');
    if (!wanted || !on || song) return;                           // 받는 사이에 껐거나 이미 도착함
    song = begin(b, VOLUME, { loop: true, loopStart: LOOP[0], loopEnd: LOOP[1] });
  } catch (e) { console.warn('음악을 틀지 못했습니다.', e); }
}
/* 휴대폰: Web Audio는 재생 중이라면서 소리가 안 나는 일이 있어, 음악은 일반 재생기(<audio>)로 틂 */
const PHONE = matchMedia('(pointer: coarse)').matches, players = {};
let failed = '';
function player(name) {
  if (!players[name]) {
    const p = players[name] = new Audio(new URL(name, import.meta.url)); p.preload = 'auto'; p.volume = .8; // 아이폰은 volume을 무시함
    if (name === 'march.mp3') p.onended = () => { p.currentTime = LOOP[0]; p.play().catch(() => {}); };
  }
  return players[name];
}
// 아이폰: 효과음이 아니라 음악으로 알려서 무음 스위치 대신 미디어 볼륨을 따르게 함 (소리를 내기 전에 정해야 함)
function asMusic() { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch {} }
// 반드시 누르는 순간에 바로 불러야 함. 막히면 다음에 누를 때 unlock이 다시 시도함
function playFile(name) { player(name).play().then(() => { failed = ''; }, e => { failed = e.name; }); }

// 브라우저가 소리를 막거나 끊었으면 화면 아무 데나 누르거나 키를 누를 때 다시 풀어 줌
function unlock() {
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
  if (PHONE && wanted && on && player('march.mp3').paused) playFile('march.mp3');
}
['pointerup', 'touchend', 'click', 'keydown'].forEach(t => addEventListener(t, unlock, true));
// 다른 탭을 보는 동안에는 멈춤
document.addEventListener('visibilitychange', () => {
  if (audio) (document.hidden ? audio.suspend() : audio.resume())?.catch?.(() => {});
  if (document.hidden) Object.values(players).forEach(p => p.pause()); else if (PHONE && wanted && on) playFile('march.mp3');
});
// 점검용: 주소 뒤에 ?sound 를 붙이면 소리 상태를 화면에 보여 줌
if (location.search === '?sound') {
  const box = document.createElement('pre'); box.style.cssText = 'position:fixed;left:8px;top:72px;z-index:9;margin:0;padding:8px;background:#000c;color:#fff;font-size:13px;pointer-events:none'; document.body.append(box);
  setInterval(() => { const p = players['march.mp3']; box.textContent = `방식 ${PHONE ? '휴대폰' : 'PC'} / 소리 ${on ? '켜짐' : '꺼짐'}\n효과음 ${audio?.state ?? '없음'}\n음악 ${p ? `${p.paused ? '멈춤' : '재생'} ${p.currentTime.toFixed(1)}초 준비${p.readyState} 오류${p.error?.code ?? '없음'}` : song ? '재생' : '없음'}\n막힘 ${failed || '없음'} / 종류 ${navigator.audioSession?.type ?? '지원 안 함'}`; }, 300);
}

export const sound = {
  get on() { return on; },
  toggle() { on = !on; try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch {} if (on) { this.wake(); if (wanted) this.play(); } else { Object.values(players).forEach(p => p.pause()); if (audio) fade(.15); } },
  // 미리 받아 두기
  preload() { if (PHONE) { player('march.mp3'); player('finale.mp3'); return; } load('march.mp3').catch(() => {}); load('finale.mp3').catch(() => {}); },
  play() { this.wake(); wanted = true; if (!on) return; if (PHONE) { if (player('march.mp3').paused) playFile('march.mp3'); } else if (audio) startSong(); },
  // 상자를 열 때: 음악을 줄이고 팡파르와 폭죽
  async finale() {
    this.wake(); wanted = false;
    if (PHONE) { player('march.mp3').pause(); if (on) playFile('finale.mp3'); return; }
    if (!audio) return; fade(.5);
    if (!on) return;
    try { const b = await clip('finale.mp3'); if (on) begin(b, .34); } catch (e) { console.warn('효과음을 틀지 못했습니다.', e); }
  },
  // 브라우저는 버튼을 누른 뒤에만 소리를 허락함
  wake() {
    if (on) asMusic();
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume?.()?.catch?.(() => {});
      if (!noise) { noise = audio.createBuffer(1, audio.sampleRate * .25, audio.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    } catch { audio = null; }
  },
  step(volume, pitch) {
    if (!on || !audio || audio.state !== 'running') return;
    const t = audio.currentTime;
    // 앞꿈치와 뒤꿈치, 두 번 사각거림
    [[0, 1], [.055, .55]].forEach(([d, v]) => {
      const n = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
      n.buffer = noise; n.playbackRate.value = .85 + Math.random() * .3;
      f.type = 'bandpass'; f.frequency.value = pitch * (.85 + Math.random() * .3); f.Q.value = .7;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(volume * v, t + d + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d + .1);
      n.connect(f).connect(g).connect(audio.destination); n.start(t + d); n.stop(t + d + .12);
    });
  },
};

/* ---------- 양이 남기는 발자국과 눈가루 ---------- */
export function makeTrail(scene) {
  const MAX = 90, zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4();
  const prints = new THREE.InstancedMesh(new THREE.BoxGeometry(.17, .02, .2), new THREE.MeshLambertMaterial({ color: '#f7fbff' }), MAX);
  for (let i = 0; i < MAX; i++) prints.setMatrixAt(i, zero);
  prints.frustumCulled = false; prints.receiveShadow = true; scene.add(prints);
  const P = 48, puffs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), P), live = [];
  for (let i = 0; i < P; i++) { puffs.setMatrixAt(i, zero); live.push({ t: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 }); }
  puffs.frustumCulled = false; scene.add(puffs);
  let n = 0, k = 0;
  return {
    // 발 하나를 디딤: x, z는 월드 좌표
    print(x, z, angle) {
      m.makeRotationY(angle).setPosition(x, .066, z); prints.setMatrixAt(n++ % MAX, m); prints.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 3; i++) { const a = live[k++ % P]; a.t = 0; a.s = .03 + Math.random() * .035; a.p.set(x, .09, z); a.v.set((Math.random() - .5) * 1.1, .7 + Math.random() * .8, .5 + Math.random() * .7); }
    },
    update(dt) {
      live.forEach((a, i) => {
        if (a.t >= 1) return;
        a.t += dt * 2.2; a.v.y -= dt * 5; a.p.addScaledVector(a.v, dt); if (a.p.y < .07) a.p.y = .07;
        const s = a.t >= 1 ? 0 : a.s * (1 - a.t * .7);
        puffs.setMatrixAt(i, m.makeScale(s, s, s).setPosition(a.p)); puffs.instanceMatrix.needsUpdate = true;
      });
    },
  };
}
