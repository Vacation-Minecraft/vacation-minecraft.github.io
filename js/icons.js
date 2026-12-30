// 16x16 도트 아이콘
const PALETTE = { k: '#2a1a12', b: '#8a5a2e', B: '#c08a4a', y: '#efb244', w: '#fff6e4', g: '#cfc3ae', r: '#c8323f', R: '#7d1f3b', p: '#d9578f', o: '#f0b23e', G: '#439a74', s: '#4e9ad8', v: '#6a359f', m: '#f4e7c9' };
const ART = {
  horn: ['................', '..............kk', '............kkBk', '..........kkBBBk', '.s.......kBBBBk.', '...s....kBwBBBk.', 's......kBwBBBbk.', '..s...kBwBBBbk..', '......kyyBBbk...', '.....kByyybk....', '....kBBBbbk.....', '...kBBbbkk......', '..kyybkk........', '.kwyykk.........', '.kkkk...........', '................'],
  letter: ['................', '................', '.kkkkkkkkkkkkkk.', '.kwggggggggggwk.', '.kgwggggggggwgk.', '.kggwggggggwggk.', '.kgggwggggwgggk.', '.kggggwkkwggggk.', '.kwwwwkrrkwwwwk.', '.kwwwwkrrkwwwwk.', '.kwwwwwkkwwwwwk.', '.kppoooGGGsssvk.', '.kppoooGGGsssvk.', '.kkkkkkkkkkkkkk.', '................', '................'],
  pc: ['................', '.kkkkkkkkkkkkkk.', '.kggggggggggggk.', '.kgssssssssssgk.', '.kgswssssyyssgk.', '.kgssssssyyssgk.', '.kgssssssssssgk.', '.kgssGGssssssgk.', '.kgsGGGGssGGsgk.', '.kgGGGGGGGGGGgk.', '.kggggggggggggk.', '.kkkkkkkkkkkkkk.', '......kggk......', '....kkkggkkk....', '....kggggggk....', '....kkkkkkkk....'],
  book: ['................', '..kkkkkkkkkkk...', '.kRrrrrrrrrrrk..', '.kRryyyyyyyrrk..', '.kRryrrrrryrrk..', '.kRryryyyryrrk..', '.kRryrrrrryrrk..', '.kRryyyyyyyrrk..', '.kRrrrrrrrrrrk..', '.kRrrrrrrrrrrk..', '.kRrrrrrrrrrrk..', '.kRkkkkkkkkkkk..', '.kRmmmmmmmmmmk..', '.kRkkkkkkkkkkk..', '..kkkkkkkkkkkk..', '................'],
};
export function drawIcon(canvas, name) {
  const S = 8, g = (canvas.width = canvas.height = 16 * S, canvas.getContext('2d')); // 크게 그려 두면 어떤 화면 크기로 줄여도 도트가 고르게 보임
  ART[name]?.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') { g.fillStyle = PALETTE[c]; g.fillRect(x * S, y * S, S, S); } }));
}
