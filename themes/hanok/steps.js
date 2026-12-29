// 발소리와 눈 발자국
import * as THREE from '../../vendor/three.min.js';

/* ---------- 발소리: 파일 없이 짧은 잡음으로 만듦 ---------- */
let audio = null, noise = null, on = true;
try { on = localStorage.getItem('sound') !== 'off'; } catch {}
export const sound = {
  get on() { return on; },
  toggle() { on = !on; try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch {} if (on) this.wake(); },
  // 브라우저는 버튼을 누른 뒤에만 소리를 허락함
  wake() {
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
