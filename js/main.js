import { CONFIG } from './config.js';
import { drawIcon } from './icons.js';

// 공통 틀: 상자, 대화창, 버튼. 배경과 연출은 themes/<이름>/scene.js 에 있습니다.
const base = new URL(`../themes/${CONFIG.theme}/`, import.meta.url);

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
let world = null; // 테마가 만든 3D 장면. 만들지 못하면 null로 두고 상자만 보여 줍니다.

/* ---------- 상자 안 ---------- */
document.querySelectorAll('.icon').forEach(c => drawIcon(c, c.dataset.icon));
const slots = document.querySelector('.slots');
for (let i = 0; i < 27; i++) {
  const cell = document.createElement('div'), item = { 11: ['horn', 'voice'], 13: ['letter', 'invite'], 15: ['book', 'book'] }[i];
  if (item) {
    const c = document.createElement('canvas'); c.width = c.height = 16; drawIcon(c, item[0]);
    cell.className = 'full'; cell.append(c);
    cell.onclick = () => { const a = $(`item-${item[1]}`); a.scrollIntoView({ block: 'center' }); a.classList.add('lit'); setTimeout(() => a.classList.remove('lit'), 900); a.querySelector('.stone').focus(); };
  }
  slots.append(cell);
}
$('download').href = CONFIG.installer;
$('size').textContent = `, ${CONFIG.installerSize}`;
const invite = $('invite');
if (/^https:\/\/(discord\.gg|discord\.com\/invite)\//.test(CONFIG.discordInvite)) { invite.href = CONFIG.discordInvite; invite.target = '_blank'; }
else { invite.setAttribute('aria-disabled', 'true'); invite.textContent = '초대장 준비 중'; }
$('read').onclick = () => { const open = $('guide').hidden; $('guide').hidden = !open; $('read').textContent = open ? '설명서 덮기' : '설명서 펼치기'; $('read').setAttribute('aria-expanded', open); };

function showChest() { $('talk').hidden = $('hint').hidden = $('bar').hidden = true; $('chest').hidden = false; $('chest-title').focus({ preventScroll: true }); }
$('close').onclick = () => { $('chest').hidden = true; if (world) world.closeChest(); else say('또 필요하면 언제든 열어 봐.', '상자 열기', showChest); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('chest').hidden) $('close').click(); });

/* ---------- 대화 ---------- */
let action = null, typing = null;
function say(text, button, fn) {
  $('next').textContent = button; $('next').classList.add('wait'); $('talk').hidden = false; $('hint').hidden = true; action = fn;
  type(text, () => { $('next').classList.remove('wait'); $('next').focus({ preventScroll: true }); });
}
$('next').onclick = () => { const f = action; action = null; $('talk').hidden = true; f?.(); };

// 타이핑 효과: 한글은 ㅇ, 이, 일 순서로 치는 것처럼 한 글자씩 완성됨
const FIRST = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], KEY = 42, REST = { '.': 330, '!': 330, '?': 330, ',': 170, ' ': 30 };
function strokes(ch) {
  const n = ch.charCodeAt(0) - 0xac00;
  if (n < 0 || n > 11171) return [ch];
  const open = String.fromCharCode(0xac00 + n - n % 28);
  return n % 28 ? [FIRST[Math.floor(n / 588)], open, ch] : [FIRST[Math.floor(n / 588)], ch];
}
function type(text, done) {
  cancelAnimationFrame(typing?.id);
  const steps = []; let at = 250;
  [...text].forEach((ch, i, all) => {
    for (const part of strokes(ch)) { steps.push([at, all.slice(0, i).join('') + part, all.slice(i + 1).join('')]); at += KEY; }
    at += REST[ch] || 0;
  });
  // 아직 안 나온 글자도 투명하게 자리를 잡아 두어 줄이 밀리지 않음. 화면 낭독기에는 문장을 한 번에 전달
  const full = document.createElement('span'), shown = document.createElement('span'), rest = document.createElement('span');
  full.className = 'sr'; full.textContent = text; shown.ariaHidden = rest.ariaHidden = 'true'; rest.className = 'rest'; rest.textContent = text;
  $('line').replaceChildren(full, shown, rest);
  const from = performance.now(), job = typing = { finish() { cancelAnimationFrame(job.id); typing = null; shown.textContent = text; rest.textContent = ''; done(); } };
  let k = 0;
  (function tick() {
    if ($('talk').hidden) { typing = null; return; }
    const t = performance.now() - from;
    while (k < steps.length && steps[k][0] <= t) k++;
    if (k) { shown.textContent = steps[k - 1][1]; rest.textContent = steps[k - 1][2]; }
    if (k === steps.length) return job.finish();
    job.id = requestAnimationFrame(tick);
  })();
}
// 말하는 중에 화면을 누르면 끝까지 바로 보여 줌. 위쪽 버튼은 원래대로 동작
addEventListener('click', e => {
  if (!typing || $('talk').hidden || e.target.closest?.('#bar, #chest')) return;
  e.preventDefault(); e.stopPropagation(); typing.finish();
}, true);
addEventListener('keydown', e => {
  if (!typing || $('talk').hidden || e.repeat || !['Enter', ' '].includes(e.key) || e.target.closest?.('#bar, #chest')) return;
  e.preventDefault(); e.stopPropagation(); typing.finish();
}, true);

/* ---------- 눈꺼풀 ---------- */
const eyes = document.querySelector('.eyes');
const setEyes = v => { eyes.style.setProperty('--open', v); $('world').style.filter = v >= 1 ? '' : `blur(${((1 - v) * 10).toFixed(1)}px)`; };

/* ---------- 시작 ---------- */
start().catch(err => {
  console.warn('3D 화면을 만들지 못해 상자만 보여 줍니다.', err);
  world = null; setEyes(1);
  document.body.classList.remove('asleep'); document.body.classList.add('no3d'); showChest();
});

async function start() {
  const theme = await import(new URL('scene.js', base));
  $('hello').textContent = theme.text.hello;
  document.querySelector('.who').textContent = theme.text.speaker;
  $('chest-title').textContent = theme.text.chest;
  document.body.style.setProperty('--fallback', `url(${new URL('fallback.webp', base)})`);
  world = await theme.play({ $, calm, touch, say, showChest, setEyes });
}
