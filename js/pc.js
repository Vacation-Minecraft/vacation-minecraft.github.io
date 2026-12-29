// 내 PC 확인하기: 브라우저가 알려 주는 만큼만 읽어 쉐이더팩을 추천합니다.
// 읽은 값은 이 화면에만 보여 주고 어디에도 저장하거나 보내지 않습니다.
import { CONFIG } from './config.js';

/* ---------- 추천 단계 ---------- */
const mod = s => `https://modrinth.com/mod/${s}/versions?g=${CONFIG.gameVersion}&l=fabric`;
const shader = s => `https://modrinth.com/shader/${s}/versions?g=${CONFIG.gameVersion}`;
const MAKEUP = ['MakeUp Ultra Fast', shader('makeup-ultra-fast-shaders')], COMP = ['Complementary Reimagined', shader('complementary-reimagined')];
export const TIERS = [
  { name: '쉐이더 없이', title: '쉐이더는 쓰지 않는 게 좋아요', why: '쉐이더를 켜면 많이 끊길 수 있어요. 대신 Sodium 모드를 넣으면 화면이 더 부드러워져요.', set: [['렌더 거리', '8'], ['시뮬레이션 거리', '5'], ['쉐이더', '끄기']] },
  { name: '가벼운 쉐이더', title: '가벼운 쉐이더를 쓸 수 있어요', why: '그림자를 뺀 가벼운 설정부터 시작해 보세요.', pack: MAKEUP, profile: '그림자 없음 중간', set: [['렌더 거리', '8~10'], ['시뮬레이션 거리', '6'], ['쉐이더 프로필', '그림자 없음 중간']] },
  { name: '보통 쉐이더', title: '쉐이더를 써도 괜찮아요', why: '그림자와 물 반사가 있는 쉐이더를 중간 설정으로 쓰기 좋아요.', pack: COMP, profile: 'Medium', set: [['렌더 거리', '10~12'], ['시뮬레이션 거리', '8'], ['쉐이더 프로필', 'Medium']] },
  { name: '예쁜 쉐이더', title: '쉐이더를 마음껏 써도 돼요', why: '쉐이더를 높은 설정으로 쓰기 좋은 그래픽카드예요.', pack: COMP, profile: 'High', set: [['렌더 거리', '12~16'], ['시뮬레이션 거리', '10'], ['쉐이더 프로필', 'High']] },
];

/* ---------- 그래픽카드 이름으로 단계 정하기. 모르는 이름이면 null ---------- */
export function gpuTier(name) {
  const n = name.replace(/\((R|TM)\)/gi, ' ').replace(/\s+/g, ' ');
  let m;
  if ((m = n.match(/RTX (\d)0(\d0)\b/i))) return +m[2] >= 60 || +m[1] >= 4 ? 3 : 2;
  if (/RTX (PRO )?A?\d{4}/i.test(n)) return 2;
  if ((m = n.match(/GTX (\d{3,4})( ?Ti)?(M)?\b/i))) {
    const v = +m[1], t = v >= 1660 ? 2 : v >= 1600 ? 1 : v >= 1060 ? 2 : v >= 1000 ? 1 : v >= 970 ? 2 : v >= 950 || v >= 770 && v < 900 || v === 750 && m[2] ? 1 : 0;
    return m[3] ? Math.max(0, t - 1) : t;
  }
  if ((m = n.match(/GeForce MX ?(\d{3})/i))) return +m[1] >= 350 ? 1 : 0;
  if (/GeForce/i.test(n)) return 0;
  if ((m = n.match(/Vega (\d+)/i))) return +m[1] >= 56 ? 2 : +m[1] >= 6 ? 1 : 0;
  if (/Radeon VII/i.test(n)) return 3;
  if ((m = n.match(/RX (\d{4})/i))) { const v = +m[1]; return v >= 7000 || v >= 6650 || v >= 5700 && v < 6000 ? 3 : v >= 6600 || v >= 5600 && v < 6000 ? 2 : 1; }
  if ((m = n.match(/RX (\d{3})\b/i))) return +m[1] % 100 >= 70 ? 2 : 1;
  if (/Radeon.* \d{3}M\b/i.test(n) || /Radeon R9/i.test(n) || /AMD Radeon Graphics/i.test(n)) return 1;
  if (/Radeon/i.test(n)) return 0;
  if ((m = n.match(/Arc ([AB])(\d)\d0\b/i))) return m[1].toUpperCase() === 'B' ? 3 : +m[2] >= 5 ? 2 : 1;
  if (/Arc|Iris Xe/i.test(n)) return 1;
  if (/Intel/i.test(n)) return 0;
  if (/Apple M\d+ (Max|Ultra)/i.test(n)) return 3;
  if (/Apple M\d+ Pro/i.test(n)) return 2;
  if (/Apple M\d/i.test(n)) return 1;
  return null;
}
const built = n => /Intel(?!.*Arc.* [AB]\d{3})|Radeon(\(TM\))? Graphics|Radeon.*\d{3}M\b|Vega ([3-9]|1[01])\b/i.test(n); // CPU에 붙은 내장 그래픽
export const clean = raw => { const m = raw.match(/^ANGLE \([^,]*, (.*?)(?: \(0x[0-9a-f]+\))?(?: Direct3D.*| OpenGL.*|, .*)?\)(, or similar)?$/i); return (m ? m[1] : raw).replace(/^ANGLE Metal Renderer: /, '').replace(/\/PCIe.*|, or similar$/g, '').replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim(); };

function readGpu() {
  const c = document.createElement('canvas'), g = c.getContext('webgl', { powerPreference: 'high-performance' });
  if (!g) return '';
  const e = g.getExtension('WEBGL_debug_renderer_info'), raw = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || '');
  g.getExtension('WEBGL_lose_context')?.loseContext();
  return raw;
}

// 읽은 값 → { tier(모르면 null), gpu, notes }
export function judge({ raw, ram, cores, pixels }) {
  const gpu = clean(raw), notes = [];
  if (!raw || /SwiftShader|llvmpipe|Basic Render|Software/i.test(raw)) return { tier: null, gpu: '확인하지 못함', notes: ['브라우저의 그래픽 가속이 꺼져 있어서 그래픽카드를 볼 수 없어요. 아래에서 직접 골라 주세요.'] };
  let tier = gpuTier(raw);
  if (/or similar/i.test(raw)) { tier = null; notes.push('이 브라우저는 정확한 그래픽카드 이름을 숨겨요. Chrome이나 Edge로 열면 더 정확해요.'); }
  else if (tier === null) notes.push('처음 보는 그래픽카드라 판단하지 못했어요. 아래에서 직접 골라 주세요.');
  else {
    if (built(raw)) notes.push('CPU에 들어 있는 내장 그래픽으로 보여요. 별도 그래픽카드가 있는 컴퓨터라면 더 높은 단계를 골라도 돼요.');
    if (ram && ram <= 4 && tier > 0) { tier--; notes.push('메모리가 적은 편이라 한 단계 낮게 추천했어요.'); }
    if (pixels > 7e6 && tier > 1) { tier--; notes.push('화면 해상도가 높아 그래픽카드가 할 일이 많아서 한 단계 낮게 추천했어요.'); }
    if (cores && cores <= 4) notes.push('CPU가 바빠질 수 있으니 렌더 거리를 추천보다 조금 낮춰 보세요.');
  }
  return { tier, gpu, notes };
}

/* ---------- 화면 ---------- */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const link = (text, href) => el('a', { href, target: '_blank', rel: 'noopener', textContent: text });
const table = rows => el('dl', {}, ...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));

export function checkPc(box) {
  const ua = navigator.userAgent, phone = /Android|iPhone|iPad|Mobile/i.test(ua) || /Mac/.test(ua) && navigator.maxTouchPoints > 1;
  if (phone) { box.replaceChildren(el('p', { textContent: '휴대폰이나 태블릿에서는 확인할 수 없어요. 마인크래프트를 할 컴퓨터에서 이 페이지를 열어 주세요.' })); return; }
  const ram = navigator.deviceMemory, cores = navigator.hardwareConcurrency, w = Math.round(screen.width * devicePixelRatio), h = Math.round(screen.height * devicePixelRatio);
  const r = judge({ raw: readGpu(), ram, cores, pixels: w * h });
  const out = el('div', { className: 'advice' }), pick = el('div', { className: 'pick', role: 'group', ariaLabel: '추천 단계 고르기' });
  const show = t => {
    [...pick.children].forEach((b, i) => b.setAttribute('aria-pressed', i === t));
    const T = TIERS[t], steps = [
      el('li', {}, '먼저 위의 ', el('b', { textContent: '음성채팅 설치기' }), '로 설치하고, 게임은 꺼 주세요.'),
      T.pack ? el('li', {}, link('Sodium', mod('sodium')), '과 ', link('Iris', mod('iris')), `를 눌러 맨 위에 있는 ${CONFIG.gameVersion}용 파일을 하나씩 내려받아요.`)
        : el('li', {}, link('Sodium', mod('sodium')), `을 눌러 맨 위에 있는 ${CONFIG.gameVersion}용 파일을 내려받아요.`),
      el('li', {}, '키보드에서 ', el('b', { textContent: 'Windows 키 + R' }), '을 누르고 ', el('code', { textContent: '%appdata%\\.vacation-minecraft\\mods' }), '를 붙여 넣어 폴더를 연 다음, 받은 파일을 그 안에 넣어요.'),
    ];
    if (T.pack) steps.push(
      el('li', {}, link(T.pack[0], T.pack[1]), ' 쉐이더팩을 내려받아요. 압축은 풀지 않아요.'),
      el('li', {}, '게임에서 ', el('b', { textContent: '설정 → 비디오 설정 → 셰이더 팩 설정' }), '을 열고, 받은 파일을 그 창에 끌어다 놓은 뒤 골라서 ', el('b', { textContent: '적용' }), '을 눌러요.'),
      el('li', {}, '쉐이더팩 설정에서 프로필을 ', el('b', { textContent: T.profile }), '로 맞춰요. 끊기면 한 단계씩 낮춰 보세요.'));
    out.replaceChildren(el('h4', { textContent: T.title }), el('p', { textContent: T.why }), table(T.set), el('h4', { textContent: '설치하는 방법' }), el('ol', {}, ...steps));
  };
  TIERS.forEach((t, i) => pick.append(el('button', { type: 'button', className: 'stone small', textContent: t.name, onclick: () => show(i) })));
  box.replaceChildren(
    table([['그래픽카드', r.gpu], ['메모리', ram ? `약 ${ram}GB${ram >= 8 ? ' 이상' : ''}` : '알 수 없음'], ['CPU 스레드', cores ? `${cores}개` : '알 수 없음'], ['화면', `${w}×${h}`]]),
    ...r.notes.map(t => el('p', { textContent: t })),
    el('p', { className: 'fine', textContent: r.tier === null ? '내 컴퓨터에 맞을 것 같은 단계를 골라 보세요. 잘 모르겠으면 가벼운 쉐이더부터 해 보세요.' : '추천이 맞지 않으면 다른 단계를 눌러 볼 수 있어요.' }), pick, out,
    el('p', { className: 'fine', textContent: '이 결과는 이 화면에만 보이고, 어디에도 저장하거나 보내지 않아요. 그래픽카드 이름으로 어림한 추천이라 실제와 다를 수 있어요.' }));
  if (r.tier !== null) show(r.tier);
}
