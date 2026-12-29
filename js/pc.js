// 내 PC 사양 확인: 마인크래프트가 돌아가는지, BSL 쉐이더까지 쓸 수 있는지 알려 줍니다.
// 읽은 값은 이 화면에만 보여 주고 어디에도 저장하거나 보내지 않습니다.
// 기준: Mojang 공식 최소 사양(2026-07-21) = 메모리 8GB(내장 그래픽은 12GB), 4코어, Vulkan 1.3 그래픽카드
//       https://www.minecraft.net/en-us/article/minecraft-java-edition-system-requirements
import { CONFIG } from './config.js';

const mod = s => `https://modrinth.com/mod/${s}/versions?g=${CONFIG.gameVersion}&l=fabric`;
const BSL = `https://modrinth.com/shader/bsl-shaders/versions?g=${CONFIG.gameVersion}`;

/* ---------- 그래픽카드 이름 → 0 마크 어려움, 1 마크만, 2 BSL 중간, 3 BSL 높음, null 모름 ---------- */
export function gpuTier(name) {
  const n = name.replace(/\((R|TM)\)/gi, ' ').replace(/\s+/g, ' ');
  let m;
  if ((m = n.match(/RTX (\d)0(\d0)\b/i))) return +m[2] >= 60 || +m[1] >= 4 ? 3 : 2;
  if (/RTX (PRO )?A?\d{4}/i.test(n)) return 2;
  if ((m = n.match(/GTX (\d{3,4})( ?Ti)?(M)?\b/i))) {
    const v = +m[1], strong = v >= 1660 || v >= 1060 && v < 1100 || v >= 970 && v < 1000;
    if (strong && !m[3]) return 2;
    return v >= 850 || v === 745 || v === 750 ? 1 : 0; // 이보다 오래된 카드는 Vulkan 1.3을 지원하지 않음
  }
  if (/GeForce (MX ?\d{3}|GT 10\d0|9[34]0M|8[34]0M)/i.test(n)) return 1;
  if (/GeForce/i.test(n)) return 0;
  if ((m = n.match(/Vega (\d+)/i))) return +m[1] >= 56 ? 2 : 1;
  if (/Radeon VII/i.test(n)) return 3;
  if ((m = n.match(/RX (\d{4})/i))) { const v = +m[1]; return v >= 6650 || v >= 5700 && v < 6000 ? 3 : v >= 6600 || v >= 5600 && v < 6000 ? 2 : 1; }
  if ((m = n.match(/RX (\d{3})\b/i))) return +m[1] % 100 >= 70 ? 2 : 1;
  if (/Radeon.* \d{3}M\b/i.test(n) || /Radeon R9/i.test(n) || /AMD Radeon Graphics/i.test(n)) return 1;
  if (/Radeon/i.test(n)) return 0;
  if ((m = n.match(/Arc ([AB])(\d)\d0\b/i))) return m[1].toUpperCase() === 'B' ? 3 : +m[2] >= 5 ? 2 : 1;
  if (/Arc|Iris Xe|Iris Plus/i.test(n)) return 1;
  if ((m = n.match(/(?:HD|Iris|Pro) Graphics (?:P)?(\d+)/i))) return m[1].length === 3 && !/^[56]0[05]$/.test(m[1]) ? 1 : 0; // HD 4000, HD 5500처럼 네 자리는 옛날 것
  if (/UHD Graphics/i.test(n)) return 1;
  if (/Intel/i.test(n)) return 0;
  if (/Apple M\d+ (Max|Ultra)/i.test(n)) return 3;
  if (/Apple M\d+ Pro/i.test(n)) return 2;
  if (/Apple M\d/i.test(n)) return 1;
  return null;
}
const built = n => /Intel(?!.*Arc.* [AB]\d{3})|Radeon(\(TM\))? (R\d )?Graphics|Radeon.* \d{3}M\b|Vega ([3-9]|1[01])\b/i.test(n); // CPU에 붙은 내장 그래픽
export const clean = raw => { const m = raw.match(/^ANGLE \([^,]*, (.*?)(?: \(0x[0-9a-f]+\))?(?: Direct3D.*| OpenGL.*|, .*)?\)(, or similar)?$/i); return (m ? m[1] : raw).replace(/^ANGLE Metal Renderer: /, '').replace(/\/PCIe.*|, or similar$/g, '').replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim(); };

function readGpu() {
  const c = document.createElement('canvas'), g = c.getContext('webgl', { powerPreference: 'high-performance' });
  if (!g) return '';
  const e = g.getExtension('WEBGL_debug_renderer_info'), raw = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || '');
  g.getExtension('WEBGL_lose_context')?.loseContext();
  return raw;
}

// 읽은 값 → { tier(모르면 null), gpu, why: 사양이 모자란 이유, notes, ask: 그래픽카드를 직접 고르게 할지 }
export function judge({ raw, ram, cores, pixels }, picked = null) {
  const hidden = !raw || /SwiftShader|llvmpipe|Basic Render|Software/i.test(raw), vague = /or similar/i.test(raw), inside = !hidden && built(raw), why = [], notes = [];
  let tier = picked ?? (hidden || vague ? null : gpuTier(raw));
  if (tier === null) notes.push(hidden ? '브라우저의 그래픽 가속이 꺼져 있어서 그래픽카드를 볼 수 없어요.' : vague ? '이 브라우저는 정확한 그래픽카드 이름을 숨겨요. Chrome이나 Edge로 열면 자동으로 확인돼요.' : '처음 보는 그래픽카드라 판단하지 못했어요.');
  if (tier === 0) why.push('그래픽카드가 오래돼서 최소 사양에 못 미쳐요.');
  if (ram && ram <= 4) why.push('메모리가 부족해요. 8GB 이상이어야 해요.');
  if (cores && cores < 4) why.push('CPU 코어가 부족해요. 4코어 이상이어야 해요.');
  if (why.length) tier = 0;
  else if (tier !== null) {
    if (tier > 1 && pixels > 7e6) { tier--; notes.push('화면 해상도가 높아서 그래픽카드가 할 일이 많은 점도 고려했어요.'); }
    if (inside && picked === null && ram === 8) notes.push('내장 그래픽을 쓰는 컴퓨터는 메모리가 12GB 이상이어야 공식 최소 사양에 맞아요.');
  }
  return { tier, gpu: hidden ? '확인하지 못함' : clean(raw), why, notes, ask: !(ram && ram <= 4 || cores && cores < 4) && (hidden || vague || inside || gpuTier(raw) === null) };
}

/* ---------- 화면 ---------- */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const b = t => el('b', { textContent: t });
const link = (text, href) => el('a', { href, target: '_blank', rel: 'noopener', textContent: text });
const table = rows => el('dl', {}, ...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
const verdict = (name, ok, text) => el('p', { className: `verdict ${ok ? 'yes' : 'no'}` }, el('span', { className: 'mark', ariaHidden: 'true', textContent: ok ? 'O' : 'X' }), el('span', {}, b(name), ` ${text}`));

function install(profile, mac) {
  return el('ol', {},
    mac ? el('li', {}, '아래 설명서를 보고 Fabric을 먼저 설치하고, 게임은 꺼 주세요.') : el('li', {}, '먼저 위의 ', b('음성채팅 설치기'), '로 설치하고, 게임은 꺼 주세요.'),
    el('li', {}, link('Sodium', mod('sodium')), '과 ', link('Iris', mod('iris')), `를 눌러 맨 위에 있는 ${CONFIG.gameVersion}용 파일을 하나씩 내려받아요. 쉐이더를 켜는 데 필요한 모드예요.`),
    mac ? el('li', {}, '받은 파일을 마인크래프트의 ', b('mods'), ' 폴더에 넣어요.')
      : el('li', {}, '키보드에서 ', b('Windows 키 + R'), '을 누르고 ', el('code', { textContent: '%appdata%\\.vacation-minecraft\\mods' }), '를 붙여 넣어 폴더를 연 다음, 받은 파일을 그 안에 넣어요.'),
    el('li', {}, link('BSL Shaders', BSL), '를 내려받아요. 압축은 풀지 않아요.'),
    el('li', {}, '게임에서 ', b('설정 → 비디오 설정 → 셰이더 팩 설정'), '을 열고, 받은 BSL 파일을 그 창에 끌어다 놓은 뒤 골라서 ', b('적용'), '을 눌러요.'),
    el('li', {}, '같은 창의 셰이더 팩 설정에서 프로필을 ', b(profile), '로 맞춰요. 끊기면 한 단계씩 낮춰 보세요.'));
}

function result(r, mac) {
  if (r.tier === null) return [];
  if (r.tier === 0) return [
    verdict('마인크래프트', false, '아쉽게도 이 컴퓨터는 사양이 부족해요.'),
    el('ul', {}, ...r.why.map(t => el('li', { textContent: t }))),
    el('p', { textContent: '게임이 켜지더라도 많이 끊기거나, 앞으로 나올 버전에서는 안 켜질 수 있어요. 다른 컴퓨터가 있다면 거기서도 확인해 보세요.' })];
  const play = verdict('마인크래프트', true, '이 컴퓨터에서 할 수 있어요.');
  if (r.tier === 1) return [play, verdict('BSL 쉐이더', false, '쓰기에는 사양이 조금 부족해요.'),
    el('p', { textContent: '쉐이더 없이 하는 걸 추천해요. 끊기면 비디오 설정에서 렌더 거리를 8 정도로 낮춰 보세요.' })];
  const profile = r.tier === 3 ? 'High' : 'Medium';
  return [play, verdict('BSL 쉐이더', true, '이 컴퓨터에서 쓸 수 있어요.'),
    table([['BSL 프로필', profile], ['렌더 거리', r.tier === 3 ? '12~16' : '10~12']]), el('h4', { textContent: 'BSL 쉐이더 설치하는 방법' }), install(profile, mac)];
}

export function checkPc(box) {
  const ram = navigator.deviceMemory, cores = navigator.hardwareConcurrency, w = Math.round(screen.width * devicePixelRatio), h = Math.round(screen.height * devicePixelRatio);
  const pc = { raw: readGpu(), ram, cores, pixels: w * h }, mac = /Mac/.test(navigator.userAgent);
  const draw = picked => {
    const r = judge(pc, picked), pick = [];
    if (r.ask) pick.push(
      el('p', { className: 'fine', textContent: r.tier === null || picked !== null ? '내 컴퓨터와 가장 가까운 것을 골라 주세요.' : 'CPU에 들어 있는 내장 그래픽으로 보여요. 별도 그래픽카드가 있는 컴퓨터라면 골라 주세요.' }),
      el('div', { className: 'pick', role: 'group', ariaLabel: '그래픽카드 고르기' }, ...[['10년 넘은 컴퓨터', 0], ['사무용 노트북, 내장 그래픽', 1], ['GTX 1060, RX 570 이상', 2], ['RTX 2060, RX 6700 이상', 3]].map(([t, v]) => {
        const k = el('button', { type: 'button', className: 'stone small', textContent: t, onclick: () => { draw(v); box.querySelectorAll('.pick button')[v].focus(); } }); k.setAttribute('aria-pressed', picked === v); return k;
      })));
    box.replaceChildren(
      table([['그래픽카드', r.gpu], ['메모리', ram ? `약 ${ram}GB${ram >= 8 ? ' 이상' : ''}` : '알 수 없음'], ['CPU 스레드', cores ? `${cores}개` : '알 수 없음'], ['화면', `${w}×${h}`]]),
      ...r.notes.map(t => el('p', { textContent: t })), ...(r.tier === null ? pick : []),
      el('div', { className: 'advice', ariaLive: 'polite' }, ...result(r, mac)), ...(r.tier === null ? [] : pick),
      el('p', { className: 'fine', textContent: '이 결과는 이 화면에만 보이고, 어디에도 저장하거나 보내지 않아요. 마인크래프트 공식 최소 사양과 그래픽카드 이름으로 어림한 결과라 실제와 조금 다를 수 있어요.' }));
  };
  draw(null);
}
