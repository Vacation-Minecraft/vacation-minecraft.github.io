// 내 PC 사양 확인: 마인크래프트가 돌아가는지, BSL 쉐이더까지 쓸 수 있는지 알려 줍니다.
// 읽은 값은 이 화면에만 보여 주고 어디에도 저장하거나 보내지 않습니다.
// 기준: Mojang 공식 최소 사양(2026-07-21) = 메모리 8GB(내장 그래픽은 12GB), 4코어, Vulkan 1.3 그래픽카드
//       https://www.minecraft.net/en-us/article/minecraft-java-edition-system-requirements
import { CONFIG } from './config.js?v=14';

// 쉐이더에 필요한 파일 3개. page는 받을 파일을 못 찾았을 때 대신 여는 페이지입니다.
const FILES = [['Sodium', 'mod', 'sodium', 'fabric'], ['Iris', 'mod', 'iris', 'fabric'], ['BSL 쉐이더', 'shader', 'bsl-shaders', 'iris']]
  .map(([name, type, slug, loader]) => ({ name, slug, loader, page: `https://modrinth.com/${type}/${slug}/versions?g=${CONFIG.gameVersion}&l=${loader}` }));

// 서버 버전에 맞는 최신 정식 파일을 Modrinth에서 찾습니다. 파일 이름만 물어보고 사양은 보내지 않습니다.
const found = {};
const latest = ({ slug, loader }) => found[slug] ??= fetch(`https://api.modrinth.com/v2/project/${slug}/version?${new URLSearchParams({ game_versions: `["${CONFIG.gameVersion}"]`, loaders: `["${loader}"]` })}`)
  .then(r => r.json()).then(list => {
    const files = list.find(v => v.version_type === 'release').files, f = files.find(x => x.primary) ?? files[0];
    if (!f.url.startsWith('https://cdn.modrinth.com/')) throw new Error('모르는 주소');
    return f;
  }).catch(() => { delete found[slug]; return null; });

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
const table = rows => el('dl', {}, ...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))));
const verdict = (name, ok, text) => el('p', { className: `verdict ${ok ? 'yes' : 'no'}` }, el('span', { className: 'mark', ariaHidden: 'true', textContent: ok ? 'O' : 'X' }), el('span', {}, b(name), ` ${text}`));

const shot = (name, alt) => el('img', { src: `img/guide/${name}.svg`, width: 480, height: 270, loading: 'lazy', alt });

function downloads() {
  const help = el('p', { className: 'fine', hidden: true, textContent: '버튼을 누르면 파일 목록 페이지가 열려요. 맨 위에 있는 파일의 내려받기 버튼을 눌러 주세요.' });
  return [el('div', { className: 'files' }, ...FILES.map(f => {
    const name = el('span', { className: 'fine' }), a = el('a', { className: 'stone', href: f.page, target: '_blank', rel: 'noopener', textContent: `${f.name} 받기` });
    latest(f).then(file => {
      if (!file) { help.hidden = false; return; }
      a.href = file.url; a.removeAttribute('target'); name.textContent = file.filename;
    });
    return el('div', {}, a, name);
  })), help];
}

function copyBox(text, what = '주소') {
  const code = el('code', { textContent: text }), k = el('button', { type: 'button', className: 'stone small', textContent: `${what} 복사`, onclick: async () => {
    try { await navigator.clipboard.writeText(text); k.textContent = '복사했어요'; }
    catch { getSelection().selectAllChildren(code); k.textContent = 'Ctrl+C를 눌러 주세요'; }
    setTimeout(() => { k.textContent = `${what} 복사`; }, 3000);
  } });
  return el('div', { className: 'copy' }, code, k);
}

function install(profile, mac) {
  const li = (...kids) => el('li', {}, ...kids), key = t => el('kbd', { textContent: t });
  return [el('ol', {},
    mac ? li('아래 설명서를 보고 ', b('Fabric'), '을 먼저 설치해요. 게임이 켜져 있으면 꺼 주세요.')
      : li('위에 있는 ', b('음성채팅 설치기'), '를 먼저 실행해요. 이미 했다면 넘어가요. 게임이 켜져 있으면 꺼 주세요.'),
    li('버튼 3개를 하나씩 눌러 파일을 모두 받아요. 브라우저가 물어보면 ', b('유지'), '나 ', b('저장'), '을 눌러요.', ...downloads(),
      shot('shader-1-files', '다운로드 폴더에 sodium, iris로 시작하는 JAR 파일과 BSL로 시작하는 ZIP 파일이 있는 예시')),
    mac ? li('Finder에서 ', key('Shift'), ' + ', key('Command'), ' + ', key('G'), '를 누르고, 아래 주소를 붙여 넣어 마인크래프트 폴더를 열어요.', copyBox('~/Library/Application Support/minecraft'))
      : li('마인크래프트 폴더를 열어요. ', b('주소 복사'), '를 누르고, 키보드에서 ', key('Windows'), ' + ', key('R'), '을 함께 눌러요. 작은 창이 뜨면 ', key('Ctrl'), ' + ', key('V'), '로 붙여 넣고 ', b('확인'), '을 눌러요.', copyBox('%appdata%\\.vacation-minecraft'),
        shot('shader-2-open', 'Windows 키와 R을 함께 눌러 실행 창을 열고, 주소를 붙여 넣은 다음 확인을 누르는 예시')),
    li('방금 연 폴더에서 ', b('mods'), ` 폴더로 들어가요.${mac ? ' 없으면 새로 만들어요.' : ''} 다운로드 폴더에 있는 `, b('sodium'), '과 ', b('iris'), ' 파일 2개를 그 안으로 끌어다 놓아요.',
      shot('shader-3-put', '다운로드 폴더의 sodium과 iris 파일을 mods 폴더로 끌어다 놓는 예시')),
    li('뒤로 가기로 ', b('mods'), ' 폴더에서 나와요. 빈 곳을 마우스 오른쪽 버튼으로 눌러 ', b(mac ? '신규 폴더' : '새로 만들기 → 폴더'), '를 고르고, 이름을 ', b('shaderpacks'), '로 정해요. 그 안에 ', b('BSL'), ' 파일을 넣어요. 압축은 풀지 않아요.', copyBox('shaderpacks', '이름'),
      shot('shader-4-bsl', 'mods 폴더 옆에 shaderpacks 폴더를 새로 만들고, 그 안에 BSL 파일을 넣는 예시'),
      el('p', { className: 'fine', textContent: 'shaderpacks 폴더가 이미 있으면 새로 만들지 말고 그 폴더에 넣어요.' })),
    mac ? li('마인크래프트 런처에서 ', b(`fabric-loader-${CONFIG.gameVersion}`), '을 골라 ', b('플레이'), '를 눌러요.')
      : li('마인크래프트 런처에서 ', b('Vacation Minecraft (음성채팅)'), '을 골라 ', b('플레이'), '를 눌러요.',
        shot('4-launcher', '런처 아래쪽 목록을 열어 Vacation Minecraft (음성채팅)을 고르고 플레이를 누르는 예시')),
    li('서버나 내 월드에 들어가서 ', key('I'), ' 키를 눌러요. 목록에서 ', b('BSL'), '을 고르고 ', b('적용'), ', ', b('완료'), '를 차례로 눌러요. 화면의 빛과 그림자가 바뀌면 끝이에요!',
      shot('shader-5-pick', '게임에서 I 키를 누르고, 목록에서 BSL을 고른 다음 적용과 완료를 차례로 누르는 예시'),
      el('p', { className: 'fine', textContent: '창이 안 열리면 한/영 키를 한 번 누르고 다시 해 보세요.' })),
    ...(profile === 'High' ? [] : [li('이 컴퓨터에 맞게 조금 가볍게 바꿔요. 다시 ', key('I'), ' 키를 누르고 ', b('셰이더 팩 설정...'), '으로 들어가 ', b('프로필'), '을 ', b(profile), '으로 바꾼 뒤 ', b('적용'), '을 눌러요.',
      shot('shader-6-profile', '셰이더 팩 설정을 누르고 프로필을 Medium으로 바꾼 다음 적용을 누르는 예시'))])),
  el('p', {}, '게임 중에 ', key('K'), ' 키를 누르면 쉐이더를 끄고 켤 수 있어요. ', profile === 'High' ? '끊기면 I 키 → 셰이더 팩 설정... → 프로필을 Medium으로 낮춰 보세요.' : '그래도 끊기면 프로필을 Low로 낮춰 보세요.'),
  el('p', { className: 'fine', textContent: '그림은 이해를 돕는 예시라서 실제 화면과 조금 다를 수 있어요. 빨간 번호 순서대로 하면 돼요.' })];
}

// Windows는 설치기가 다 해 주고, 직접 넣는 방법은 접어 둡니다.
function withInstaller(profile) {
  return [el('p', {}, '위에 있는 ', b('설치기'), '를 실행하고 ', b('BSL 쉐이더도 설치할까요?'), '에 체크한 채로 ', b('설치하기'), '를 눌러요. 필요한 파일을 받아서 넣고, 품질도 이 컴퓨터에 맞춰 줘요.'),
    ...(CONFIG.installer ? [el('div', {}, el('a', { className: 'stone go', href: CONFIG.installer, download: '', textContent: '설치기 내려받기' }))] : []),
    el('details', {}, el('summary', { textContent: '설치기 없이 직접 넣는 방법' }), el('div', {}, ...install(profile, false)))];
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
    table([['BSL 프로필', profile], ['렌더 거리', r.tier === 3 ? '12~16' : '10~12']]), el('h4', { textContent: 'BSL 쉐이더 설치하는 방법' }), ...(mac ? install(profile, mac) : withInstaller(profile))];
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
