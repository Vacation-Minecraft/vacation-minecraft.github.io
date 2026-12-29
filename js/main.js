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
fetch(CONFIG.installer, { method: 'HEAD' }).then(r => { const n = +r.headers.get('content-length'); if (r.ok && n) $('size').textContent = `, ${(n / 1048576).toFixed(1)}MB`; }).catch(() => {});
const invite = $('invite');
if (/^https:\/\/(discord\.gg|discord\.com\/invite)\//.test(CONFIG.discordInvite)) { invite.href = CONFIG.discordInvite; invite.target = '_blank'; }
else { invite.setAttribute('aria-disabled', 'true'); invite.textContent = '초대장 준비 중'; }
$('read').onclick = () => { const open = $('guide').hidden; $('guide').hidden = !open; $('read').textContent = open ? '설명서 덮기' : '설명서 펼치기'; $('read').setAttribute('aria-expanded', open); };

function showChest() { $('talk').hidden = $('hint').hidden = $('bar').hidden = true; $('chest').hidden = false; $('chest-title').focus({ preventScroll: true }); }
$('close').onclick = () => { $('chest').hidden = true; if (world) world.closeChest(); else say('또 필요하면 언제든 열어 봐.', '상자 열기', showChest); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('chest').hidden) $('close').click(); });

/* ---------- 대화 ---------- */
let action = null;
function say(text, button, fn) { $('line').textContent = text; $('next').textContent = button; $('talk').hidden = false; $('hint').hidden = true; action = fn; $('next').focus({ preventScroll: true }); }
$('next').onclick = () => { const f = action; action = null; $('talk').hidden = true; f?.(); };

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
