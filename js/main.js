import { CONFIG } from './config.js?v=14';
import { drawIcon } from './icons.js?v=8';
import { checkPc } from './pc.js?v=11'; // pc.js를 고치면 이 숫자도 올려 주세요

// 공통 틀: 상자, 대화창, 버튼. 배경과 연출은 themes/<이름>/scene.js 에 있습니다.
const base = new URL(`../themes/${CONFIG.theme}/`, import.meta.url);

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1; // 휴대폰과 태블릿
let world = null; // 테마가 만든 3D 장면. 만들지 못하면 null로 두고 상자만 보여 줍니다.

/* ---------- 상자 안 ---------- */
document.querySelectorAll('.icon').forEach(c => drawIcon(c, c.dataset.icon));
const slots = document.querySelector('.slots');
const openAt = Date.parse(CONFIG.openAt) || 0;
let soon = !!$('soon') && Date.now() < openAt; // 서버를 열기 전이면 초대장만 보여 줌
// 휴대폰에서는 게임을 할 수 없으니 디스코드 초대장과 'PC에서 열어 주세요' 안내만 보여 줌
if (phone && $('phone-note')) { $('phone-note').hidden = false; for (const id of ['voice', 'pc', 'book']) $(`item-${id}`).hidden = true; }
function fillSlots() {
  slots.replaceChildren();
  const ITEMS = phone || soon ? { 13: ['letter', 'invite'] } : { 10: ['horn', 'voice'], 12: ['letter', 'invite'], 14: ['pc', 'pc'], 16: ['book', 'book'] };
  for (let i = 0; i < 27; i++) {
    const cell = document.createElement('div'), item = ITEMS[i];
    if (item && $(`item-${item[1]}`)) {
      const c = document.createElement('canvas'); drawIcon(c, item[0]);
      cell.className = 'full'; cell.append(c);
      cell.onclick = () => { const a = $(`item-${item[1]}`); a.scrollIntoView({ block: 'center' }); a.classList.add('lit'); setTimeout(() => a.classList.remove('lit'), 900); a.querySelector('.stone').focus(); };
    }
    slots.append(cell);
  }
}
fillSlots();
if (CONFIG.installer) { $('download').href = CONFIG.installer; $('size').textContent = `, ${CONFIG.installerSize}`; }
else { $('download').removeAttribute('href'); $('download').setAttribute('aria-disabled', 'true'); $('download').textContent = '설치기 준비 중'; }
const invite = $('invite');
if (/^https:\/\/(discord\.gg|discord\.com\/invite)\//.test(CONFIG.discordInvite)) { invite.href = CONFIG.discordInvite; invite.target = '_blank'; }
else { invite.setAttribute('aria-disabled', 'true'); invite.textContent = '초대장 준비 중'; }
if ($('check')) $('check').onclick = () => { const open = $('pc').hidden; if (open) checkPc($('pc')); $('pc').hidden = !open; $('check').textContent = open ? '결과 닫기' : '내 PC 확인하기'; $('check').setAttribute('aria-expanded', open); }; // 예전 index.html이 남아 있으면 버튼이 없을 수 있음
$('read').onclick = () => { const open = $('guide').hidden; $('guide').hidden = !open; $('read').textContent = open ? '설명서 덮기' : '설명서 펼치기'; $('read').setAttribute('aria-expanded', open); };

/* ---------- 서버 여는 시각 ---------- */
if (soon) {
  $('soon-when').textContent = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long', hour: 'numeric', ...(openAt % 3600000 ? { minute: 'numeric' } : {}) }).format(openAt);
  const tick = () => {
    const s = Math.ceil((openAt - Date.now()) / 1000);
    soon = s > 0;
    $('soon').hidden = !soon; $('chest').classList.toggle('closed', soon);
    if (!soon) { clearInterval(timer); fillSlots(); if (!CONFIG.installer) { location.hash = 'chest'; location.reload(); } return; } // 기다리던 화면도 새로 올린 설치기를 바로 보게 함
    const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    $('soon-left').textContent = `${d ? `${d}일 ` : ''}${d || h ? `${h}시간 ` : ''}${d || h || m ? `${m}분 ` : ''}${s % 60}초 남았어요`;
  };
  const timer = setInterval(tick, 1000); tick();
}

function showChest() { $('talk').hidden = $('hint').hidden = $('bar').hidden = true; $('chest').hidden = false; $('chest-title').focus({ preventScroll: true }); }
$('close').onclick = () => { $('chest').hidden = true; if (world) world.closeChest(); else say('또 필요하면 언제든 열어 봐.', '상자 열기', showChest); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('chest').hidden) $('close').click(); });

/* ---------- 대화 ---------- */
let action = null, typing = null, aside = 0;
const TALK = 75, HELLO = 120, REST = { '.': 330, '!': 330, '?': 330, ',': 250 }; // 한 글자가 나오는 간격(1/1000초)과 문장 부호에서 쉬는 시간
// 버튼 없이 부르면 혼잣말: 잠깐 나왔다가 저절로 사라짐
function say(text, button, fn) {
  clearTimeout(aside);
  $('next').hidden = !button; $('next').textContent = button || ''; $('next').classList.add('wait'); $('talk').hidden = false; $('hint').hidden = true; action = fn;
  type($('line'), text, TALK, () => !$('talk').hidden, () => {
    if (!button) { aside = setTimeout(() => { $('talk').hidden = true; }, 1800); return; }
    $('next').classList.remove('wait'); $('next').focus({ preventScroll: true });
  });
}
$('next').onclick = () => { const f = action; action = null; $('talk').hidden = true; f?.(); };

let greeting = '', early = false; // early: 3D 화면이 준비되기 전에 미리 누름
const sleeping = () => document.body.classList.contains('asleep');
function greet(text) {
  if (text === greeting) return;
  greeting = text; $('hello').className = ''; $('tap').hidden = true;
  type($('hello'), text, HELLO, sleeping, () => { $('tap').hidden = early || location.hash === '#chest'; }); // 인사가 끝나면 안내가 바로 나와 깜빡임
}

// 한 글자씩 나타내기. alive()가 거짓이 되면 그만둠
function type(place, text, pace, alive, done) {
  cancelAnimationFrame(typing?.id);
  const chars = [...text], span = (name, s) => { const el = document.createElement('span'); el.className = name; el.textContent = s; return el; };
  // 아직 안 나온 글자도 투명하게 자리를 잡아 두어 줄이 밀리지 않음. 화면 낭독기에는 문장을 한 번에 전달
  const box = span('', ''), shown = span('', ''), rest = span('rest', text);
  shown.ariaHidden = rest.ariaHidden = 'true'; box.append(span('sr', text), shown, rest); place.replaceChildren(box);
  const job = typing = { alive, talk: place.id === 'line', finish() { cancelAnimationFrame(job.id); typing = null; shown.textContent = text; rest.textContent = ''; done(); } };
  let k = 0, wait = 250, last = performance.now();
  (function tick() {
    if (!alive()) { typing = null; return; }
    const now = performance.now(); wait -= Math.min(250, now - last); last = now; // 화면이 잠깐 멈춰도 글자가 한꺼번에 나오지 않음
    const before = k;
    while (k < chars.length && wait <= 0) { wait += pace + (REST[chars[k]] || 0); k++; }
    if (k !== before) { shown.textContent = chars.slice(0, k).join(''); rest.textContent = chars.slice(k).join(''); }
    if (k === chars.length) return job.finish();
    job.id = requestAnimationFrame(tick);
  })();
}
// 글자가 나오는 중에 누르면 끝까지 바로 보여 줌. 위쪽 버튼은 원래대로 동작
const busy = e => typing?.alive() && !e.target.closest?.('#bar, #chest');
addEventListener('pointerup', e => { if (busy(e)) e.stopPropagation(); }, true);
addEventListener('click', e => { if (busy(e)) { e.preventDefault(); e.stopPropagation(); typing.finish(); } else press(); }, true);
addEventListener('keydown', e => {
  if (!busy(e) && !['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) press();
  if (!busy(e) || e.repeat || (typing.talk ? !['Enter', ' '].includes(e.key) : ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) return;
  e.preventDefault(); e.stopPropagation(); typing.finish();
}, true);
function press() { if (!world && !$('tap').hidden && sleeping()) early = $('tap').hidden = true; }
greet($('hello').textContent);

/* ---------- 눈꺼풀 ---------- */
const eyes = document.querySelector('.eyes');
const setEyes = v => { eyes.style.setProperty('--open', v); $('world').style.filter = v >= 1 ? '' : `blur(${((1 - v) * 10).toFixed(1)}px)`; };

/* ---------- 시작 ---------- */
window.started = true; // 여기까지 왔으면 파일이 서로 맞는 것
start().catch(err => {
  if (err instanceof SyntaxError && window.freshen?.()) return; // 장면 파일끼리 버전이 섞인 경우
  console.warn('3D 화면을 만들지 못해 상자만 보여 줍니다.', err);
  world = null; setEyes(1);
  document.body.classList.remove('asleep'); document.body.classList.add('no3d'); showChest();
});

async function start() {
  const theme = await import(new URL('scene.js' + new URL(import.meta.url).search, base));
  greet(theme.text.hello); $('tap').textContent = theme.text.tap;
  document.querySelector('.who').textContent = theme.text.speaker;
  $('chest-title').textContent = theme.text.chest;
  document.body.style.setProperty('--fallback', `url(${new URL('fallback.webp', base)})`);
  world = await theme.play({ $, calm, touch, say, showChest, setEyes });
  if (early) dispatchEvent(new Event('click')); // 미리 눌러 두었으면 준비되자마자 눈을 뜸
}
